/**
 * Code.gs
 * Webアプリのエントリーポイント・ルーティング・権限制御。
 *
 * ページ:
 *   ?page=home  (既定) … トップ（申請用・管理用ボタン）
 *   ?page=apply        … 申請入力画面
 *   ?page=admin        … 管理画面（管理者のみ）
 */

function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) ? e.parameter.page : 'home';
  var tmplName, title = 'ERP代行申請';

  if (page === 'apply') { tmplName = 'Apply'; title = 'ERP代行申請｜申請'; }
  else if (page === 'admin') { tmplName = 'Admin'; title = 'ERP代行申請｜管理'; }
  else { tmplName = 'Index'; }

  var t = HtmlService.createTemplateFromFile(tmplName);
  t.webAppUrl = getWebAppUrl();

  return t.evaluate()
    .setTitle(title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** HTMLファイルのインクルード（CSS/JS共有用） */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** デプロイされたWebアプリのURLを返す */
function getWebAppUrl() {
  return ScriptApp.getService().getUrl();
}

/** 申請画面の初期データ（申請者情報＋フォーム定義） */
function getInitData() {
  return {
    user: getApplicantContext(),
    schema: getFormSchema(),
    webAppUrl: getWebAppUrl()
  };
}

// ---- 管理者権限 --------------------------------------------------------------

/** 管理者・ERP処理者いずれも未設定なら初期設定中とみなし誰でもアクセス可 */
function isAdminSetupOpen_() {
  return getList_(PROP_KEYS.ADMIN_EMAILS).length === 0 &&
    getList_(PROP_KEYS.ERP_PROCESSOR_EMAILS).length === 0;
}

function isAdmin_(email) {
  var all = getList_(PROP_KEYS.ADMIN_EMAILS)
    .concat(getList_(PROP_KEYS.ERP_PROCESSOR_EMAILS))
    .map(normEmail_);
  return all.indexOf(normEmail_(email)) >= 0;
}

function assertAdmin_() {
  if (isAdminSetupOpen_()) return;
  var email = normEmail_(Session.getActiveUser().getEmail());
  if (!isAdmin_(email)) {
    throw new Error('管理画面へのアクセス権限がありません（' + email +
      '）。スクリプトプロパティ ADMIN_EMAILS / ERP_PROCESSOR_EMAILS をご確認ください。');
  }
}

/** 管理画面の初期データ */
function getAdminInitData() {
  var email = normEmail_(Session.getActiveUser().getEmail());
  var open = isAdminSetupOpen_();
  if (!open && !isAdmin_(email)) {
    return { authorized: false, email: email, webAppUrl: getWebAppUrl() };
  }
  return {
    authorized: true,
    setupOpen: open,
    email: email,
    applications: listApplications_(),
    webAppUrl: getWebAppUrl()
  };
}
