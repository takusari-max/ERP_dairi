/**
 * Setup.gs
 * 初期設定・動作確認用の関数（GASエディタから手動実行する）。
 */

/**
 * 初期化:
 *   申請記録スプレッドシート／シートを作成し、ヘッダーを整える。
 *   現在の設定をログ出力する。
 *   ※ 初回はスプレッドシート/電話帳/メール送信の権限承認が求められる。
 */
function initialize() {
  var ss = getDataSpreadsheet_();
  getDataSheet_(); // ヘッダー作成

  Logger.log('--- ERP代行申請 設定 ---');
  Logger.log('申請記録スプレッドシート: ' + ss.getUrl());
  Logger.log('電話帳ID: ' + getProp_(PROP_KEYS.PHONEBOOK_ID, DEFAULTS.PHONEBOOK_ID));
  Logger.log('ERP処理者(通知先): ' + (getList_(PROP_KEYS.ERP_PROCESSOR_EMAILS).join(', ') || '(未設定)'));
  Logger.log('管理者: ' + (getList_(PROP_KEYS.ADMIN_EMAILS).join(', ') || '(未設定)'));
  Logger.log('送信者名: ' + getProp_(PROP_KEYS.SENDER_NAME, DEFAULTS.SENDER_NAME));
  try { Logger.log('WebアプリURL: ' + getWebAppUrl()); } catch (e) { Logger.log('WebアプリURL: (未デプロイ)'); }
  return ss.getUrl();
}

/**
 * スクリプトプロパティの一括設定（必要に応じて値を書き換えて一度だけ実行）。
 * 管理コンソールの「プロジェクトの設定 > スクリプトプロパティ」から手動設定してもよい。
 */
function setupProperties() {
  var props = {};
  props[PROP_KEYS.PHONEBOOK_ID] = '1GbWVn7HZ7fPWpiv2GTdpMXksU-SBzCM0UdAc7Bwb02M';
  // props[PROP_KEYS.DATA_SPREADSHEET_ID] = '';            // 記録先を固定したい場合
  props[PROP_KEYS.ERP_PROCESSOR_EMAILS] = 'erp-processor@example.com';
  props[PROP_KEYS.ADMIN_EMAILS] = 'admin@example.com';
  // props[PROP_KEYS.CC_EMAILS] = '';
  props[PROP_KEYS.SENDER_NAME] = DEFAULTS.SENDER_NAME;

  PropertiesService.getScriptProperties().setProperties(props, false);
  Logger.log('スクリプトプロパティを設定しました。');
  Object.keys(props).forEach(function (k) { Logger.log('  ' + k + ' = ' + props[k]); });
}

/** 電話帳から自分の情報・承認者が正しく取れるか確認 */
function diagnoseDirectory() {
  var ctx = getApplicantContext();
  Logger.log(JSON.stringify(ctx, null, 2));
  return ctx;
}

/** テストメールを自分宛に送る（権限承認の確認用） */
function sendTestMail() {
  var to = normEmail_(Session.getActiveUser().getEmail());
  MailApp.sendEmail({
    to: to,
    subject: '【ERP代行申請】テストメール',
    body: 'これはテストメールです。送信が正しく行えています。',
    name: getProp_(PROP_KEYS.SENDER_NAME, DEFAULTS.SENDER_NAME)
  });
  Logger.log('テストメールを送信しました: ' + to);
}
