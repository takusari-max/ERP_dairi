/**
 * Compute.gs
 * 申請内容から自動計算される値（派生値）と入力チェック。
 *
 * 注意:
 *   ここの計算ロジックは、入力画面のリアルタイム表示用に
 *   ClientCommon.html 側にも同じ内容を実装している。
 *   ロジックを変更する場合は両方を合わせて更新すること。
 *   （記録・メール・検証はサーバー側=このファイルの値を正とする）
 */

// 食事・飲食代の勘定科目区分 → 勘定科目名／ERPひな型
var FOOD_ACCOUNTS = {
  '①': '会議費 ／ 【TSC】部門費用雑費－会議・出張等にともなう食事・喫茶代',
  '②': '少額社外交際費 ／ 【TSC】部門費用雑費－飲食代（税抜き＠10,000円以下、社外）',
  '③': '交際費（その他の交際費） ／ 【TSC】部門費用雑費－飲食代（その他）'
};

/** 数値化（カンマ・空白除去） */
function num_(x) {
  var n = parseFloat(String(x == null ? '' : x).replace(/[, ]/g, ''));
  return isNaN(n) ? 0 : n;
}

/**
 * 派生値を計算して返す。
 * @param {string} categoryId 'food' | 'taxi' | 'gift' など
 * @param {Object} v 入力値
 * @return {Object} 項目名 -> 値
 */
function computeDerived_(typeId, categoryId, v) {
  v = v || {};
  var d = {};

  if (categoryId === 'food') {
    var senpo = num_(v['先方人数']);
    var touho = num_(v['当方人数']);
    var goukei = senpo + touho;
    var total = num_(v['総額（税込み）']);
    d['合計人数'] = goukei;
    d['単価（税抜き）'] = goukei > 0 ? Math.round(Math.ceil(total / 1.1) / goukei) : '';

    var shagai = senpo > 0 ? 'はい' : 'いいえ';
    d['参加者に社外者を含む'] = shagai;

    var kaigi = v['会議や出張に伴う飲食/喫茶である'] || '';
    var kubun = '';
    if (kaigi === 'はい') {
      kubun = '①';
    } else if (kaigi === 'いいえ') {
      if (shagai === 'いいえ') {
        kubun = '③';
      } else {
        kubun = (d['単価（税抜き）'] !== '' && d['単価（税抜き）'] <= 10000) ? '②' : '③';
      }
    }
    d['勘定科目区分'] = kubun;
    d['勘定科目（ＥＲＰひな型）'] = FOOD_ACCOUNTS[kubun] || '';

  } else if (categoryId === 'taxi') {
    var rs = v['使用理由'] || [];
    if (!Array.isArray(rs)) rs = [rs];
    var has16 = rs.some(function (r) { return ['①', '②', '③', '④', '⑤', '⑥'].indexOf(r) >= 0; });
    var has78 = rs.some(function (r) { return ['⑦', '⑧'].indexOf(r) >= 0; });
    var t = '';
    if (has78 && !has16) t = '【ＴＳＣ】部門費用雑費－香典・寸志等';
    else if (has16 && !has78) t = '【ＴＳＣ】部門費用雑費－その他雑費';
    else if (has16 && has78) t = '【ＴＳＣ】部門費用雑費－その他雑費 ／ 香典・寸志等（理由が混在しています）';
    d['ＥＲＰひな型'] = t;

  } else if (categoryId === 'gift') {
    d['ＥＲＰひな型'] = '【TSC】部門費用雑費－贈答金品';
  }

  return d;
}

/**
 * 入力チェック。エラーメッセージの配列を返す（空なら正常）。
 */
function validateSubmission_(schema, typeId, categoryId, values, derived) {
  var errors = [];
  var cat = findCategory_(schema, typeId, categoryId);
  if (!cat) { errors.push('申請種別が不正です。'); return errors; }

  (cat.fields || []).forEach(function (fld) {
    if (fld.type === 'computed' || fld.type === 'info') return;

    // 表示条件を満たさない項目はスキップ
    if (fld.showIf) {
      if (values[fld.showIf.field] !== fld.showIf.equals) return;
    }

    var required = !!fld.required;

    // 食事明細: 勘定科目区分に応じて要否が変わる
    if (fld.categoryReq) {
      var kubun = derived['勘定科目区分'] || '';
      if (!kubun) return; // 区分未確定なら必須チェックしない
      var rule = fld.categoryReq[kubun];
      if (rule === 'na') return;
      required = (rule === 'req');
    }

    var val = values[fld.name];
    var empty = (val === undefined || val === null || val === '' ||
      (Array.isArray(val) && val.length === 0));
    if (required && empty) {
      errors.push('「' + fld.name + '」は必須です。');
    }
  });

  return errors;
}
