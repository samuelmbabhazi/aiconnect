// The words of the view a visitor picks their AI in (ConnectChoices.tsx), in each built in language. `{account}` stands
// for the AI of a row, such as ChatGPT.

import type { Locale } from '../pickerMessages.ts';

export interface ConnectChoiceMessages {
  title: string;
  text: string;
  continueWith: string;
  // Under TensorPass's row.
  tensorpassLine: string;
  // The row of the wallet the page has, when it runs in the TensorPass app, and the line under that row.
  withApp: string;
  walletLine: string;
  // The tag of a row that goes through the AI Wallet extension on a computer, or the TensorPass app on a phone.
  byExtension: string;
  byApp: string;
  more: string;
  // Under the rows, once the visitor followed one to the extension's page.
  afterInstall: string;
  reload: string;
}

const en: ConnectChoiceMessages = {
  title: 'Connect your AI',
  text: 'Choose the account that answers you on this site.',
  continueWith: 'Continue with {account}',
  tensorpassLine: 'Free answers when available',
  withApp: 'Continue with the TensorPass app',
  walletLine: 'The accounts you added there',
  byExtension: 'Extension',
  byApp: 'App',
  more: 'More providers',
  afterInstall: 'After you add the extension, reload this page.',
  reload: 'Reload the page',
};

const fr: ConnectChoiceMessages = {
  title: 'Connectez votre IA',
  text: 'Choisissez le compte qui vous répond sur ce site.',
  continueWith: 'Continuer avec {account}',
  tensorpassLine: 'Réponses gratuites selon disponibilité',
  withApp: 'Continuer avec l\'app TensorPass',
  walletLine: 'Les comptes que vous y avez ajoutés',
  byExtension: 'Extension',
  byApp: 'App',
  more: 'Autres fournisseurs',
  afterInstall: 'Après l\'ajout de l\'extension, rechargez cette page.',
  reload: 'Recharger la page',
};

const he: ConnectChoiceMessages = {
  title: 'חברו את הבינה המלאכותית שלכם',
  text: 'בחרו את החשבון שיענה לכם באתר הזה.',
  continueWith: 'המשך עם {account}',
  tensorpassLine: 'תשובות חינם לפי הזמינות',
  withApp: 'המשך עם אפליקציית TensorPass',
  walletLine: 'החשבונות שהוספתם שם',
  byExtension: 'תוסף',
  byApp: 'אפליקציה',
  more: 'ספקים נוספים',
  afterInstall: 'אחרי הוספת התוסף, טענו את הדף מחדש.',
  reload: 'טעינת הדף מחדש',
};

const ar: ConnectChoiceMessages = {
  title: 'اربط ذكاءك الاصطناعي',
  text: 'اختر الحساب الذي يجيبك على هذا الموقع.',
  continueWith: 'المتابعة باستخدام {account}',
  tensorpassLine: 'إجابات مجانية حسب التوفر',
  withApp: 'المتابعة باستخدام تطبيق TensorPass',
  walletLine: 'الحسابات التي أضفتها هناك',
  byExtension: 'إضافة',
  byApp: 'تطبيق',
  more: 'مزوّدون آخرون',
  afterInstall: 'بعد إضافة الأداة، أعد تحميل هذه الصفحة.',
  reload: 'إعادة تحميل الصفحة',
};

const zh: ConnectChoiceMessages = {
  title: '连接你的 AI',
  text: '选择在本网站回答你的账户。',
  continueWith: '使用 {account} 继续',
  tensorpassLine: '免费回答，视可用情况而定',
  withApp: '使用 TensorPass 应用继续',
  walletLine: '你在其中添加的账户',
  byExtension: '扩展',
  byApp: '应用',
  more: '更多提供商',
  afterInstall: '添加扩展后，请重新加载此页面。',
  reload: '重新加载页面',
};

export const builtInConnectMessages: Record<Locale, ConnectChoiceMessages> = { en, fr, he, ar, zh };
