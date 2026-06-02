/**
 * Applications.gs
 * 申請の記録（スプレッドシートへ申請順に追記）・一覧取得・ERP処理完了。
 */

// 申請記録シートのヘッダー（列）
var H = {
  ID: '申請ID',
  TS: '申請日時',
  STATUS: 'ステータス',
  TYPE: '申請区分',
  CATEGORY: '申請種別',
  NAME: '申請者氏名',
  EMAIL: '申請者メール',
  DEPT: '所属部署',
  APPROVER: '承認者',
  CONTENT: '申請内容',
  ERP_USER: 'ERP処理者',
  ERP_TS: 'ERP処理日時',
  MEMO: '処理メモ',
  JSON: 'データ(JSON)'
};
var APP_HEADERS = [
  H.ID, H.TS, H.STATUS, H.TYPE, H.CATEGORY, H.NAME, H.EMAIL, H.DEPT,
  H.APPROVER, H.CONTENT, H.ERP_USER, H.ERP_TS, H.MEMO, H.JSON
];
var STATUS = { RECEIVED: '申請受付', DONE: 'ERP処理済' };

var TZ = 'Asia/Tokyo';

// ---- スプレッドシート取得 ----------------------------------------------------

function getDataSpreadsheet_() {
  var id = getProp_(PROP_KEYS.DATA_ID, '');
  if (id) return SpreadsheetApp.openById(id);

  // バインドされたスプレッドシートがあれば使う
  var active = null;
  try { active = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { active = null; }
  if (active) { setProp_(PROP_KEYS.DATA_ID, active.getId()); return active; }

  // 無ければ新規作成してIDを保存
  var created = SpreadsheetApp.create('ERP代行申請データ');
  setProp_(PROP_KEYS.DATA_ID, created.getId());
  return created;
}

function getDataSheet_() {
  var ss = getDataSpreadsheet_();
  var name = getProp_(PROP_KEYS.DATA_SHEET, DEFAULTS.DATA_SHEET);
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  ensureHeaders_(sheet);
  return sheet;
}

function ensureHeaders_(sheet) {
  var firstRow = sheet.getRange(1, 1, 1, APP_HEADERS.length).getValues()[0];
  var blank = firstRow.every(function (v) { return String(v).trim() === ''; });
  if (blank) {
    sheet.getRange(1, 1, 1, APP_HEADERS.length).setValues([APP_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, APP_HEADERS.length)
      .setFontWeight('bold').setBackground('#1565c0').setFontColor('#ffffff');
    sheet.setColumnWidth(10, 360); // 申請内容
  }
}

function getHeaderRow_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), APP_HEADERS.length);
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (s) { return String(s).trim(); });
}

function appendRecord_(sheet, record) {
  var headers = getHeaderRow_(sheet);
  var row = headers.map(function (h) { return (h in record) ? record[h] : ''; });
  sheet.appendRow(row);
}

function newApplicationId_(sheet) {
  var n = sheet.getLastRow(); // ヘッダー含む行数
  var seq = (n >= 1) ? n : 1;
  return Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss') + '-' + ('000' + seq).slice(-3);
}

// ---- 表示用テキストの組み立て -------------------------------------------------

function buildDisplayContent_(cat, values, derived, ctx, nendo, type) {
  var lines = [];
  lines.push('【' + type.label + '｜' + cat.label + '】');
  lines.push('年度: ' + nendo);
  lines.push('所属: ' + ctx.department);
  lines.push('申請者: ' + ctx.name);
  lines.push('承認者: ' + (ctx.approver || '(該当者なし)'));
  lines.push('');

  var kubun = derived['勘定科目区分'] || '';

  (cat.fields || []).forEach(function (fld) {
    if (fld.type === 'info') return;

    var v;
    if (fld.type === 'computed') v = derived[fld.name];
    else v = values[fld.name];

    if (Array.isArray(v)) v = v.join('、');
    if (v === undefined || v === null || String(v).trim() === '') return;

    if (fld.categoryReq && kubun && fld.categoryReq[kubun] === 'na') return;
    if (fld.showIf && values[fld.showIf.field] !== fld.showIf.equals) return;

    var unit = fld.unit ? (' ' + fld.unit) : '';
    lines.push(fld.name + ': ' + v + unit);
  });

  return lines.join('\n');
}

// ---- 申請の登録 --------------------------------------------------------------

/**
 * 申請を登録する（クライアントから呼ばれる）。
 * payload = { type, category, values }
 */
function submitApplication(payload) {
  payload = payload || {};
  var ctx = getApplicantContext();
  if (!ctx.found) {
    throw new Error('電話帳にあなたのメールアドレス（' + (ctx.email || '取得不可') +
      '）が見つかりませんでした。電話帳のI列(MAIL)をご確認ください。');
  }

  var schema = getFormSchema();
  var typeId = payload.type;
  var categoryId = payload.category;
  var type = findType_(schema, typeId);
  var cat = findCategory_(schema, typeId, categoryId);
  if (!type || !cat) throw new Error('申請区分・種別が不正です。');

  var values = payload.values || {};
  var nendo = values['年度'] || ctx.fiscalYear;

  var derived = computeDerived_(typeId, categoryId, values);
  var errors = validateSubmission_(schema, typeId, categoryId, values, derived);
  if (errors.length) {
    throw new Error('入力内容をご確認ください:\n・' + errors.join('\n・'));
  }

  var sheet = getDataSheet_();
  var id = newApplicationId_(sheet);
  var now = new Date();
  var display = buildDisplayContent_(cat, values, derived, ctx, nendo, type);

  var record = {};
  record[H.ID] = id;
  record[H.TS] = now;
  record[H.STATUS] = STATUS.RECEIVED;
  record[H.TYPE] = type.label;
  record[H.CATEGORY] = cat.label;
  record[H.NAME] = ctx.name;
  record[H.EMAIL] = ctx.email;
  record[H.DEPT] = ctx.department;
  record[H.APPROVER] = ctx.approver;
  record[H.CONTENT] = display;
  record[H.ERP_USER] = '';
  record[H.ERP_TS] = '';
  record[H.MEMO] = '';
  record[H.JSON] = JSON.stringify({
    type: typeId, typeLabel: type.label,
    category: categoryId, categoryLabel: cat.label,
    nendo: nendo, values: values, derived: derived,
    applicant: {
      name: ctx.name, email: ctx.email, department: ctx.department,
      approver: ctx.approver, approverEmail: ctx.approverEmail
    }
  });

  appendRecord_(sheet, record);

  var summary = {
    id: id, typeLabel: type.label, categoryLabel: cat.label,
    name: ctx.name, email: ctx.email, department: ctx.department,
    approver: ctx.approver, nendo: nendo, content: display, ts: now
  };
  try { sendAcceptanceMail_(summary); } catch (e) { Logger.log('受付メール送信エラー: ' + e); }
  try { sendProcessorNotice_(summary); } catch (e) { Logger.log('処理者通知メール送信エラー: ' + e); }

  return { ok: true, id: id };
}

// ---- 一覧・完了処理（管理画面） ----------------------------------------------

/** 申請一覧を取得（内部用・権限チェックなし） */
function listApplications_() {
  var sheet = getDataSheet_();
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  var headers = values[0].map(function (s) { return String(s).trim(); });
  var idx = {};
  headers.forEach(function (h, i) { idx[h] = i; });

  function fmt(v) {
    if (!v) return '';
    if (Object.prototype.toString.call(v) === '[object Date]') {
      return Utilities.formatDate(v, TZ, 'yyyy/MM/dd HH:mm');
    }
    return String(v);
  }

  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var g = function (h) { return idx[h] !== undefined ? row[idx[h]] : ''; };
    out.push({
      rowIndex: r + 1,
      id: g(H.ID),
      ts: fmt(g(H.TS)),
      status: g(H.STATUS),
      type: g(H.TYPE),
      category: g(H.CATEGORY),
      name: g(H.NAME),
      email: g(H.EMAIL),
      dept: g(H.DEPT),
      approver: g(H.APPROVER),
      content: g(H.CONTENT),
      erpUser: g(H.ERP_USER),
      erpTs: fmt(g(H.ERP_TS)),
      memo: g(H.MEMO)
    });
  }
  out.reverse(); // 新しい順
  return out;
}

/** 申請一覧を取得（管理者のみ） */
function refreshApplications() {
  assertAdmin_();
  return listApplications_();
}

/**
 * ERP処理完了にする（管理者のみ）。完了メールを申請者へ送信。
 */
function markComplete(id, memo) {
  assertAdmin_();
  var email = normEmail_(Session.getActiveUser().getEmail());
  var sheet = getDataSheet_();
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (s) { return String(s).trim(); });
  var idx = {};
  headers.forEach(function (h, i) { idx[h] = i; });

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idx[H.ID]]) === String(id)) {
      if (String(values[r][idx[H.STATUS]]) === STATUS.DONE) {
        return { ok: true, already: true };
      }
      var now = new Date();
      sheet.getRange(r + 1, idx[H.STATUS] + 1).setValue(STATUS.DONE);
      sheet.getRange(r + 1, idx[H.ERP_USER] + 1).setValue(email);
      sheet.getRange(r + 1, idx[H.ERP_TS] + 1).setValue(now);
      if (memo) sheet.getRange(r + 1, idx[H.MEMO] + 1).setValue(memo);

      var summary = {
        id: id,
        typeLabel: values[r][idx[H.TYPE]],
        categoryLabel: values[r][idx[H.CATEGORY]],
        name: values[r][idx[H.NAME]],
        email: values[r][idx[H.EMAIL]],
        department: values[r][idx[H.DEPT]],
        content: values[r][idx[H.CONTENT]],
        erpUser: email,
        ts: now
      };
      try { sendCompletionMail_(summary); } catch (e) { Logger.log('完了メール送信エラー: ' + e); }
      return { ok: true };
    }
  }
  throw new Error('対象の申請が見つかりません: ' + id);
}
