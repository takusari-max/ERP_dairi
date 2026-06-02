/**
 * Config.gs
 * 設定値・スクリプトプロパティの管理。
 *
 * メールアドレスや各スプレッドシートIDは、すべてスクリプトプロパティから
 * 設定できるようにしている（プロジェクトの設定 > スクリプトプロパティ）。
 */

// スクリプトプロパティのキー
var PROP_KEYS = {
  PHONEBOOK_ID: 'PHONEBOOK_SPREADSHEET_ID',   // 電話帳（社員名簿）スプレッドシートID
  PHONEBOOK_SHEET: 'PHONEBOOK_SHEET_NAME',    // 電話帳のシート名（空なら先頭シート）
  DATA_ID: 'DATA_SPREADSHEET_ID',             // 申請記録を保存するスプレッドシートID（空なら自動作成）
  DATA_SHEET: 'DATA_SHEET_NAME',              // 申請記録のシート名
  ERP_PROCESSOR_EMAILS: 'ERP_PROCESSOR_EMAILS', // ERP処理者の通知先（カンマ区切り）
  ADMIN_EMAILS: 'ADMIN_EMAILS',              // 管理画面アクセス可能な管理者（カンマ区切り）
  CC_EMAILS: 'CC_EMAILS',                    // 通知メールのCC（任意・カンマ区切り）
  SENDER_NAME: 'MAIL_SENDER_NAME'            // 送信者名
};

// 既定値
var DEFAULTS = {
  PHONEBOOK_ID: '1GbWVn7HZ7fPWpiv2GTdpMXksU-SBzCM0UdAc7Bwb02M',
  PHONEBOOK_SHEET: '',
  DATA_SHEET: '申請記録',
  SENDER_NAME: 'ERP代行申請システム'
};

/** スクリプトプロパティを取得（未設定なら既定値） */
function getProp_(key, def) {
  var v = PropertiesService.getScriptProperties().getProperty(key);
  if (v === null || v === undefined || String(v).trim() === '') {
    return (def === undefined || def === null) ? '' : def;
  }
  return v;
}

/** スクリプトプロパティを設定 */
function setProp_(key, val) {
  PropertiesService.getScriptProperties().setProperty(key, String(val));
}

/** カンマ・改行・セミコロン区切りのプロパティを配列で取得 */
function getList_(key) {
  var raw = getProp_(key, '');
  if (!raw) return [];
  return raw.split(/[,\n;]+/).map(function (s) { return s.trim(); }).filter(String);
}
