/**
 * Directory.gs
 * 電話帳（社員名簿）連携。
 *
 * 電話帳スプレッドシートはA〜L列が下記の順:
 *   A:ユニット B:本部 C:部 D:グループ E:職位 F:氏名 G:カナ
 *   H:電話番号 I:MAIL J:FAX K:備考 L:送信用アドレス
 *
 * ・ログインユーザーのGmailアドレスをI列(MAIL)と照合し、F列(氏名)等を取得する。
 * ・所属部署は本部/部/グループから自動生成する。
 * ・承認者は「申請者と同じグループの職位がGMの人」。
 *   グループが空欄の場合は「同じ部の職位が部長の人」。
 */

var DIR_COL = {
  UNIT: 0, HONBU: 1, BU: 2, GROUP: 3, POSITION: 4, NAME: 5,
  KANA: 6, TEL: 7, MAIL: 8, FAX: 9, BIKOU: 10, SENDADDR: 11
};

/** 全角英数字・全角スペースを半角化 */
function toHalf_(s) {
  return String(s == null ? '' : s)
    .replace(/[！-～]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
    .replace(/　/g, ' ');
}

/** メールアドレス比較用に正規化 */
function normEmail_(s) { return toHalf_(String(s == null ? '' : s).trim()).toLowerCase(); }

/** 職位など比較キー用に正規化 */
function normKey_(s) { return toHalf_(String(s == null ? '' : s).trim()); }

/** セル値を文字列化（トリム） */
function str_(v) { return v == null ? '' : String(v).trim(); }

/** 電話帳の全データを2次元配列で取得（1行目はヘッダー想定） */
function getDirectoryValues_() {
  var id = getProp_(PROP_KEYS.PHONEBOOK_ID, DEFAULTS.PHONEBOOK_ID);
  var ss = SpreadsheetApp.openById(id);
  var sheetName = getProp_(PROP_KEYS.PHONEBOOK_SHEET, DEFAULTS.PHONEBOOK_SHEET);
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) {
    throw new Error('電話帳シートが見つかりません: ' + (sheetName || '(先頭シート)'));
  }
  return sheet.getDataRange().getValues();
}

/** 現在の年度（4月始まり）を返す */
function currentFiscalYear_() {
  var now = new Date();
  var y = now.getFullYear();
  var m = now.getMonth() + 1;
  return (m >= 4) ? y : y - 1;
}

/** 本部/部/グループから所属部署名を生成 */
function composeDepartment_(ctx) {
  return [ctx.honbu, ctx.bu, ctx.group].filter(function (s) { return s && String(s).trim(); }).join(' ');
}

/** 職位がGM（グループマネージャー）か */
function isGroupManager_(pos) {
  var p = normKey_(pos);
  return p === 'GM' || p.indexOf('GM') >= 0;
}

/** 職位が部長か（副部長は除外） */
function isDeptManager_(pos) {
  var p = normKey_(pos);
  if (p.indexOf('副') >= 0) return false;
  return p === '部長' || p.indexOf('部長') >= 0;
}

/** 電話帳の行を人物オブジェクトに変換 */
function rowToPerson_(row, sameDept) {
  return {
    name: str_(row[DIR_COL.NAME]),
    email: str_(row[DIR_COL.SENDADDR]) || str_(row[DIR_COL.MAIL]),
    position: str_(row[DIR_COL.POSITION]),
    group: str_(row[DIR_COL.GROUP]),
    bu: str_(row[DIR_COL.BU]),
    honbu: str_(row[DIR_COL.HONBU]),
    sameDept: !!sameDept
  };
}

/**
 * 承認者を判定する。
 * グループがあれば「同じグループ かつ 職位GM」、
 * 無ければ「同じ部 かつ 職位部長」を探す。
 * 複数該当する場合は同一部署（本部+部）を優先。
 */
function findApprover_(applicant, values) {
  var wantGroup = normKey_(applicant.group);
  var wantBu = normKey_(applicant.bu);
  var wantHonbu = normKey_(applicant.honbu);
  var candidates = [];

  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var pos = row[DIR_COL.POSITION];
    if (wantGroup) {
      if (isGroupManager_(pos) && normKey_(row[DIR_COL.GROUP]) === wantGroup) {
        var same = (normKey_(row[DIR_COL.BU]) === wantBu) && (normKey_(row[DIR_COL.HONBU]) === wantHonbu);
        candidates.push(rowToPerson_(row, same));
      }
    } else {
      if (isDeptManager_(pos) && normKey_(row[DIR_COL.BU]) === wantBu) {
        candidates.push(rowToPerson_(row, normKey_(row[DIR_COL.HONBU]) === wantHonbu));
      }
    }
  }

  if (!candidates.length) return null;
  candidates.sort(function (a, b) { return (b.sameDept ? 1 : 0) - (a.sameDept ? 1 : 0); });
  return candidates[0];
}

/**
 * ログインユーザーの申請者情報を取得する。
 * （クライアントから google.script.run で呼ばれる）
 */
function getApplicantContext() {
  var email = normEmail_(Session.getActiveUser().getEmail());
  var values = getDirectoryValues_();
  var ctx = { email: email, found: false };

  if (email) {
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (normEmail_(row[DIR_COL.MAIL]) === email) {
        ctx.found = true;
        ctx.unit = str_(row[DIR_COL.UNIT]);
        ctx.honbu = str_(row[DIR_COL.HONBU]);
        ctx.bu = str_(row[DIR_COL.BU]);
        ctx.group = str_(row[DIR_COL.GROUP]);
        ctx.position = str_(row[DIR_COL.POSITION]);
        ctx.name = str_(row[DIR_COL.NAME]);
        ctx.tel = str_(row[DIR_COL.TEL]);
        ctx.sendAddr = str_(row[DIR_COL.SENDADDR]) || str_(row[DIR_COL.MAIL]);
        break;
      }
    }
  }

  ctx.department = ctx.found ? composeDepartment_(ctx) : '';
  ctx.fiscalYear = currentFiscalYear_();

  if (ctx.found) {
    var ap = findApprover_(ctx, values);
    ctx.approver = ap ? ap.name : '';
    ctx.approverEmail = ap ? ap.email : '';
  } else {
    ctx.approver = '';
    ctx.approverEmail = '';
  }
  return ctx;
}
