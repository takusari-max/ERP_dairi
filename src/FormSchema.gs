/**
 * FormSchema.gs
 * 申請フォームの項目定義（GitHubの2つのExcelの各シート内容を反映）。
 *
 * 大分類(types): 請求書払い / 立替払
 *   各 type は categories(中分類=Excelの各シート)を持つ。
 *   各 category は fields(入力項目)を持つ。
 *
 * 入力項目を変更したい場合は、基本的にこのファイルだけを編集すればよい。
 *
 * field の type:
 *   text / number / date / textarea / email / select / checkboxGroup / computed / info
 * 主なプロパティ:
 *   name        … 項目名（記録のキー・ラベルを兼ねる。category内で一意）
 *   required    … 必須かどうか
 *   options     … select/checkboxGroup の選択肢（文字列 or {value,label}）
 *   unit        … 入力欄の後ろに表示する単位（例: 円, 名）
 *   placeholder … プレースホルダ
 *   help        … 補足説明
 *   showIf      … {field, equals} 指定フィールドが値のときだけ表示
 *   categoryReq … 食事明細用。勘定科目区分①②③ごとの要否 {'①':'req'|'opt'|'na', ...}
 *   group       … 入力欄をグルーピングする見出し
 *   computed    … type:'computed' の項目はサーバー/クライアント双方で自動計算（Compute.gs参照）
 */

// タクシー代の使用理由（②タクシー代明細 H9:H16）
var TAXI_REASONS = [
  { value: '①', label: '①交通不便のため（出張先が最寄駅から遠く公共機関なし等）' },
  { value: '②', label: '②多量の荷物運搬のため' },
  { value: '③', label: '③業務多忙等で、終電（終バス）に間に合わなかったため' },
  { value: '④', label: '④出張先の用務が長引き、終電（終バス）に間に合わなかったため' },
  { value: '⑤', label: '⑤自家出で出張時に、用務先の指定時刻に間に合う始電・始バスがなかったため' },
  { value: '⑥', label: '⑥その他緊急だったため' },
  { value: '⑦', label: '⑦お客さまとの懇親会場まで、または懇親会場から利用したため' },
  { value: '⑧', label: '⑧お客さまとの懇親会等で、終電・終バスに間に合わなかったため' }
];

// ---- 共通フィールド・ビルダー -------------------------------------------------

function f_kenmei_(placeholder) {
  return { name: '件名コード', type: 'text', required: true, placeholder: placeholder || '' };
}
function f_bunkatsuSelect_() {
  return { name: '複数件名による費用分割', type: 'select', options: ['無', '有'], default: '無' };
}
function f_bunkatsuText_() {
  return {
    name: '費用分割の内容', type: 'textarea',
    showIf: { field: '複数件名による費用分割', equals: '有' },
    placeholder: '複数件名による費用分割がある場合に記載'
  };
}

// ④食事・飲食代明細（請求書払い・立替払い共通）
function category_food_() {
  function detail(name, type, categoryReq) {
    return { name: name, type: type, categoryReq: categoryReq, group: '飲食明細（勘定科目区分に応じて入力）' };
  }
  return {
    id: 'food',
    label: '④食事・飲食代',
    fields: [
      f_kenmei_(),
      { name: '総額（税込み）', type: 'number', unit: '円', required: true },
      { name: '先方人数', type: 'number', unit: '名', required: true, default: 0 },
      { name: '当方人数', type: 'number', unit: '名', required: true, default: 0 },
      { name: '合計人数', type: 'computed', unit: '名' },
      { name: '単価（税抜き）', type: 'computed', unit: '円' },
      { name: '会議や出張に伴う飲食/喫茶である', type: 'select', options: ['はい', 'いいえ'], required: true },
      { name: '参加者に社外者を含む', type: 'computed', help: '先方人数が1名以上で自動的に「はい」' },
      { name: '勘定科目区分', type: 'computed', help: '①会議費 / ②少額社外交際費 / ③交際費（自動判定）' },
      { name: '勘定科目（ＥＲＰひな型）', type: 'computed' },
      { name: '飲食明細の記入について', type: 'info',
        help: '● = 税法上および社内管理上必要 / 〇 = 社内管理上必要。下記は勘定科目区分①②③に応じて必要な項目のみ表示します。' },
      detail('実施日', 'date', { '①': 'req', '②': 'req', '③': 'req' }),
      detail('店名・目的', 'text', { '①': 'opt', '②': 'opt', '③': 'opt' }),
      detail('目的（①は会議名記載）', 'text', { '①': 'req', '②': 'opt', '③': 'opt' }),
      detail('品目（酒類を含まないこと）', 'text', { '①': 'req', '②': 'na', '③': 'na' }),
      detail('先方社名', 'text', { '①': 'req', '②': 'req', '③': 'opt' }),
      detail('先方代表者', 'text', { '①': 'req', '②': 'req', '③': 'opt' }),
      detail('先方その他全員', 'textarea', { '①': 'na', '②': 'req', '③': 'na' }),
      detail('先方との関係', 'text', { '①': 'na', '②': 'req', '③': 'na' }),
      detail('当方代表者（所属含む）', 'text', { '①': 'req', '②': 'req', '③': 'req' }),
      detail('当方その他全員', 'textarea', { '①': 'na', '②': 'req', '③': 'na' })
    ]
  };
}

/**
 * フォーム全体のスキーマを返す（クライアントへ渡す）。
 */
function getFormSchema() {
  return {
    version: '1.0',
    // すべての申請に共通する自動入力項目（電話帳・日付から取得）
    commonAutoFields: [
      { name: '年度', source: 'fiscalYear', type: 'number', editable: true },
      { name: '所属', source: 'department', type: 'text', readOnly: true },
      { name: '申請者', source: 'name', type: 'text', readOnly: true },
      { name: '承認者', source: 'approver', type: 'text', readOnly: true }
    ],
    types: [
      {
        id: 'invoice',
        label: '請求書払い',
        sourceFile: 'ＥＲＰ代行申請書（請求書払）s1.xlsx',
        memoLabel: '請求メモ',
        categories: [
          {
            id: 'goods',
            label: '①物品購入 他',
            fields: [
              f_kenmei_(),
              { name: '用途・品目', type: 'textarea', required: true, placeholder: '①〇〇〇〇\n②△△△△\n③◇◇◇◇' },
              f_bunkatsuSelect_(),
              f_bunkatsuText_(),
              { name: '電子承認ワークフロー 書類ID', type: 'text', help: '電子承認ワークフローにて承認済の場合に記入', placeholder: '□□□□□' }
            ]
          },
          {
            id: 'training',
            label: '②養成費（ＴＹ）',
            fields: [
              f_kenmei_('ＴＹ□□□□□'),
              { name: '研修実施日', type: 'date', required: true },
              { name: '電子承認ワークフロー 書類ID', type: 'text', required: true, placeholder: '□□□□□' }
            ]
          },
          {
            id: 'scholarship',
            label: '③奨学・寄付金（技術支援協力金）',
            fields: [
              f_kenmei_(),
              { name: '電子承認ワークフロー 書類ID', type: 'text', required: true, placeholder: '□□□□□' }
            ]
          },
          category_food_()
        ]
      },
      {
        id: 'reimburse',
        label: '立替払',
        sourceFile: 'ＥＲＰ代行申請書（立替払）s3.xlsx',
        memoLabel: '領収メモ',
        categories: [
          {
            id: 'goods',
            label: '①物品購入',
            fields: [
              f_kenmei_(),
              { name: '用途・品目', type: 'textarea', required: true, placeholder: '①〇〇〇〇\n②△△△△\n③◇◇◇◇' },
              f_bunkatsuSelect_(),
              f_bunkatsuText_(),
              { name: 'その他（自由記入）', type: 'textarea' }
            ]
          },
          {
            id: 'taxi',
            label: '②タクシー代',
            fields: [
              f_kenmei_(),
              { name: '使用区間', type: 'text', required: true, placeholder: '例）〇〇駅 → 〇〇現場' },
              { name: '使用理由', type: 'checkboxGroup', required: true, options: TAXI_REASONS,
                help: '該当する理由を選択（複数可）' },
              { name: '費用分割の記載', type: 'textarea', help: '複数件名による費用分割がある場合に記載' },
              { name: 'ＥＲＰひな型', type: 'computed', help: '使用理由①〜⑥→その他雑費 / ⑦〜⑧→香典・寸志等（自動）' }
            ]
          },
          {
            id: 'gift',
            label: '③手土産代',
            fields: [
              f_kenmei_(),
              { name: '贈答先', type: 'text', required: true, placeholder: '例）東電ＰＧ 渋川支社 等（企業・団体名）' },
              { name: '費用分割の記載', type: 'textarea', help: '複数件名による費用分割がある場合に記載' },
              { name: 'ＥＲＰひな型', type: 'computed' }
            ]
          },
          category_food_()
        ]
      }
    ]
  };
}

// ---- スキーマ検索ヘルパー -----------------------------------------------------

function findType_(schema, typeId) {
  var types = schema.types || [];
  for (var i = 0; i < types.length; i++) { if (types[i].id === typeId) return types[i]; }
  return null;
}
function findCategory_(schema, typeId, catId) {
  var t = findType_(schema, typeId);
  if (!t) return null;
  var cats = t.categories || [];
  for (var i = 0; i < cats.length; i++) { if (cats[i].id === catId) return cats[i]; }
  return null;
}
