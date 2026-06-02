/**
 * Mailer.gs
 * メール通知。送信先はスクリプトプロパティから設定する。
 *   - 申請受付メール（申請者へ）
 *   - 新規申請通知メール（ERP処理者へ）
 *   - ERP処理完了メール（申請者へ）
 */

function bodyHeader_(msg) {
  return msg + '\n\n──────────────────────\n';
}

function summaryBlock_(s) {
  var t = '';
  t += '申請ID: ' + s.id + '\n';
  t += '申請区分: ' + s.typeLabel + ' ／ ' + s.categoryLabel + '\n';
  t += '申請者: ' + (s.name || '') + '\n';
  if (s.department) t += '所属: ' + s.department + '\n';
  if (s.approver) t += '承認者: ' + s.approver + '\n';
  t += '──────────────────────\n';
  t += (s.content || '') + '\n';
  t += '──────────────────────\n';
  return t;
}

/** 申請受付メール（申請者へ） */
function sendAcceptanceMail_(s) {
  var to = s.email;
  if (!to) { Logger.log('申請者メール不明のため受付メールをスキップ'); return; }
  var name = getProp_(PROP_KEYS.SENDER_NAME, DEFAULTS.SENDER_NAME);
  var subject = '【ERP代行申請】申請を受け付けました（' + s.typeLabel + '／' + s.categoryLabel + '）';
  var body = bodyHeader_('ERP代行申請を受け付けました。')
    + summaryBlock_(s)
    + '\nERP処理が完了しましたら、改めてメールでお知らせします。\n\n※本メールは自動送信です。';
  MailApp.sendEmail({ to: to, subject: subject, body: body, name: name });
}

/** 新規申請通知メール（ERP処理者へ） */
function sendProcessorNotice_(s) {
  var to = getList_(PROP_KEYS.ERP_PROCESSOR_EMAILS);
  if (!to.length) { Logger.log('ERP_PROCESSOR_EMAILS 未設定のため処理者通知をスキップ'); return; }
  var cc = getList_(PROP_KEYS.CC_EMAILS);
  var name = getProp_(PROP_KEYS.SENDER_NAME, DEFAULTS.SENDER_NAME);
  var subject = '【ERP代行申請】新規申請があります（' + s.typeLabel + '／' + s.categoryLabel + '）';
  var body = bodyHeader_('新しいERP代行申請がありました。内容をご確認のうえ、ERP処理をお願いします。')
    + summaryBlock_(s)
    + '\n▼管理画面\n' + getWebAppUrl() + '?page=admin\n\n※本メールは自動送信です。';
  var opt = { name: name };
  if (cc.length) opt.cc = cc.join(',');
  MailApp.sendEmail(to.join(','), subject, body, opt);
}

/** ERP処理完了メール（申請者へ） */
function sendCompletionMail_(s) {
  var to = s.email;
  if (!to) { Logger.log('申請者メール不明のため完了メールをスキップ'); return; }
  var name = getProp_(PROP_KEYS.SENDER_NAME, DEFAULTS.SENDER_NAME);
  var subject = '【ERP代行申請】ERP処理（申請）が完了しました（' + s.typeLabel + '／' + s.categoryLabel + '）';
  var body = bodyHeader_('ご申請いただいたERP代行申請について、ERP処理（申請）を行いました。')
    + summaryBlock_(s)
    + (s.erpUser ? ('\n処理者: ' + s.erpUser + '\n') : '')
    + '\n※本メールは自動送信です。';
  MailApp.sendEmail({ to: to, subject: subject, body: body, name: name });
}
