// The copy of the web accounts in each built in language: the sign ins a visitor without the wallet is
// offered, the step while the sign in window is open, why a sign in did not go through, the account
// that answers once signed in, and the key a sign out leaves working. `{account}` stands for the account's
// name, such as OpenRouter. A site passes `webMessages` to the provider to word them its own way, and a word it
// leaves out takes the built in one of the page's language (webCopyOf).

import type { WebAccountId, WebSignInFailure } from '@tensorpass/aiconnect';
import { builtInConnectMessages } from './connect/connectMessages.ts';
import type { ConnectChoiceMessages } from './connect/connectMessages.ts';
import type { Locale } from './pickerMessages.ts';

export interface WebAccountMessages {
  // Not shown since 0.1.28, and kept so a site that words it goes on typechecking, as `signInWith`, `continueWith` and
  // `ownAi` are: the view that offers the accounts has its own words in `connect`.
  offerTitle?: string;
  signInWith?: string;
  signingInTitle: string;
  signingInText: string;
  cancel: string;
  answers: Record<WebAccountId, string>;
  // Under the account that answers: where the sign in lives, and who can read it.
  storedText: string;
  signOut: string;
  failures: Record<WebSignInFailure['reason'], string>;
  // After a sign out that leaves the account's key working, as OpenRouter's does: what is left to do, and
  // the link to the key's page on the account.
  activeKey: { text: string; link: string };
  // The chat's offer to subscribe when the TensorPass account has no plan. `{plan}` stands for the plan's
  // name and `{price}` for its monthly price.
  plan: PlanOfferMessages;
  // TensorPass's free answers on a site with a site key, for a visitor signed in to nothing.
  free: FreeAnswerMessages;
  // The view a visitor picks their AI in (connect/ConnectChoices.tsx). A word left out takes the built in one.
  connect?: Partial<ConnectChoiceMessages>;
}

// Every word of a language, once the site's words are laid over the built in ones.
export type WebAccountWords = WebAccountMessages & { connect: ConnectChoiceMessages };

// `{count}` stands for the free answers left. `used`, `busy` and `refused` say why the free answers ended, before the
// invitation to sign in.
export interface FreeAnswerMessages {
  intro: string;
  left: string;
  leftOne: string;
  title: string;
  used: string;
  busy: string;
  refused: string;
  continueWith?: string;
  ownAi?: string;
}

export interface PlanOfferMessages {
  title: string;
  text: string;
  // The offer once the week's free answers of an account without a plan are used.
  weekTitle: string;
  weekText: string;
  choose: string;
  perMonth: string;
  waiting: string;
  failed: string;
}

const en: WebAccountWords = {
  connect: builtInConnectMessages.en,
  signingInTitle: 'Continue in the {account} window',
  signingInText: 'Sign in there. This page continues on its own.',
  cancel: 'Cancel',
  answers: { tensorpass: 'Your TensorPass plan answers', openrouter: 'Your OpenRouter account answers' },
  storedText: 'This site keeps your sign in in this browser, and the site\'s scripts can read it. The AI Wallet '
    + 'extension keeps its accounts out of a site\'s reach.',
  signOut: 'Sign out',
  failures: {
    declined: 'You cancelled the sign in to {account}.',
    failed: '{account} did not finish the sign in. Try again.',
    expired: 'The sign in to {account} took too long. Try again.',
  },
  activeKey: {
    text: 'You signed out of this site. Your {account} key works until you delete it.',
    link: 'Delete the key on {account}',
  },
  plan: {
    title: 'Your TensorPass account has no plan yet',
    text: 'Choose a plan to get the answer here. Your question is kept and answered once the plan is active.',
    weekTitle: 'You have used this week\'s free answers',
    weekText: 'Choose a plan to get the answer here. Your question is kept and answered once the plan is '
      + 'active. Your free answers come back on Monday.',
    choose: 'Choose {plan}',
    perMonth: '{price} a month',
    waiting: 'Finish in the TensorPass tab. This chat answers once the plan is active.',
    failed: 'TensorPass did not send its plans. Try again.',
  },
  free: {
    intro: 'This site answers your first few questions for free, with no sign in. Free AI models write the answers, '
      + 'and their providers may use your question for training.',
    left: '{count} free answers left on this site',
    leftOne: '1 free answer left on this site',
    title: 'Keep the conversation going',
    used: 'You have used the free answers of this site. Choose an account to continue.',
    busy: 'Free answers are paused on this site for today. Choose an account to continue.',
    refused: 'Free answers are not available here. Choose an account to continue.',
  },
};

const fr: WebAccountWords = {
  connect: builtInConnectMessages.fr,
  signingInTitle: 'Continuez dans la fenêtre {account}',
  signingInText: 'Connectez-vous dans cette fenêtre. Cette page continue toute seule.',
  cancel: 'Annuler',
  answers: { tensorpass: 'Votre abonnement TensorPass répond', openrouter: 'Votre compte OpenRouter répond' },
  storedText: 'Ce site garde votre connexion dans ce navigateur, et ses scripts peuvent la lire. L\'extension AI '
    + 'Wallet garde ses comptes hors de portée des sites.',
  signOut: 'Se déconnecter',
  failures: {
    declined: 'Vous avez annulé la connexion à {account}.',
    failed: '{account} n\'a pas terminé la connexion. Réessayez.',
    expired: 'La connexion à {account} a pris trop de temps. Réessayez.',
  },
  activeKey: {
    text: 'Vous êtes déconnecté de ce site. Votre clé {account} fonctionne jusqu\'à ce que vous la supprimiez.',
    link: 'Supprimer la clé sur {account}',
  },
  plan: {
    title: 'Votre compte TensorPass n\'a pas encore d\'abonnement',
    text: 'Choisissez un abonnement pour obtenir la réponse ici. Votre question est gardée et reçoit sa réponse '
      + 'dès que l\'abonnement est actif.',
    weekTitle: 'Vous avez utilisé les réponses gratuites de la semaine',
    weekText: 'Choisissez un abonnement pour obtenir la réponse ici. Votre question est gardée et reçoit '
      + 'sa réponse dès que l\'abonnement est actif. Vos réponses gratuites reviennent lundi.',
    choose: 'Choisir {plan}',
    perMonth: '{price} par mois',
    waiting: 'Terminez dans l\'onglet TensorPass. Ce chat répond dès que l\'abonnement est actif.',
    failed: 'TensorPass n\'a pas envoyé ses abonnements. Réessayez.',
  },
  free: {
    intro: 'Ce site répond gratuitement à vos premières questions, sans connexion. Des modèles d\'IA gratuits rédigent '
      + 'les réponses, et leurs fournisseurs peuvent utiliser votre question pour entraîner leurs modèles.',
    left: 'Encore {count} réponses gratuites sur ce site',
    leftOne: 'Encore 1 réponse gratuite sur ce site',
    title: 'Continuez la conversation',
    used: 'Vous avez utilisé les réponses gratuites de ce site. Choisissez un compte pour continuer.',
    busy: 'Les réponses gratuites de ce site sont en pause pour aujourd\'hui. Choisissez un compte pour continuer.',
    refused: 'Les réponses gratuites ne sont pas disponibles ici. Choisissez un compte pour continuer.',
  },
};

const he: WebAccountWords = {
  connect: builtInConnectMessages.he,
  signingInTitle: 'המשיכו בחלון של {account}',
  signingInText: 'התחברו בחלון הזה. הדף ימשיך מעצמו.',
  cancel: 'ביטול',
  answers: { tensorpass: 'המנוי שלכם ב TensorPass עונה', openrouter: 'החשבון שלכם ב OpenRouter עונה' },
  storedText: 'האתר שומר את ההתחברות שלכם בדפדפן הזה, והסקריפטים של האתר יכולים לקרוא אותה. התוסף AI Wallet '
    + 'שומר את החשבונות שלו מחוץ להישג ידם של אתרים.',
  signOut: 'התנתקות',
  failures: {
    declined: 'ביטלתם את ההתחברות ל {account}.',
    failed: '{account} לא השלים את ההתחברות. נסו שוב.',
    expired: 'ההתחברות ל {account} ארכה זמן רב מדי. נסו שוב.',
  },
  activeKey: {
    text: 'התנתקתם מהאתר הזה. המפתח שלכם ב {account} פועל עד שתמחקו אותו.',
    link: 'מחיקת המפתח ב {account}',
  },
  plan: {
    title: 'לחשבון TensorPass שלכם עדיין אין מנוי',
    text: 'בחרו מנוי כדי לקבל את התשובה כאן. השאלה שלכם נשמרת ותיענה ברגע שהמנוי פעיל.',
    weekTitle: 'השתמשתם בתשובות החינמיות של השבוע',
    weekText: 'בחרו מנוי כדי לקבל את התשובה כאן. השאלה שלכם נשמרת ותיענה ברגע שהמנוי פעיל. התשובות '
      + 'החינמיות חוזרות ביום שני.',
    choose: 'בחירת {plan}',
    perMonth: '{price} לחודש',
    waiting: 'סיימו בלשונית של TensorPass. הצ׳אט יענה ברגע שהמנוי פעיל.',
    failed: 'TensorPass לא שלח את המנויים. נסו שוב.',
  },
  free: {
    intro: 'האתר הזה עונה בחינם על השאלות הראשונות שלכם, בלי להתחבר. מודלים חינמיים של בינה מלאכותית כותבים את '
      + 'התשובות, והספקים שלהם עשויים להשתמש בשאלה שלכם לאימון המודלים שלהם.',
    left: 'נותרו {count} תשובות חינמיות באתר הזה',
    leftOne: 'נותרה תשובה חינמית אחת באתר הזה',
    title: 'המשיכו את השיחה',
    used: 'השתמשתם בתשובות החינם של האתר הזה. בחרו חשבון כדי להמשיך.',
    busy: 'תשובות החינם באתר הזה מושהות להיום. בחרו חשבון כדי להמשיך.',
    refused: 'תשובות חינם אינן זמינות כאן. בחרו חשבון כדי להמשיך.',
  },
};

const ar: WebAccountWords = {
  connect: builtInConnectMessages.ar,
  signingInTitle: 'تابع في نافذة {account}',
  signingInText: 'سجّل الدخول في تلك النافذة. ستتابع هذه الصفحة من تلقاء نفسها.',
  cancel: 'إلغاء',
  answers: { tensorpass: 'اشتراكك في TensorPass يجيب', openrouter: 'حسابك في OpenRouter يجيب' },
  storedText: 'يحتفظ هذا الموقع بتسجيل دخولك في هذا المتصفح، ويمكن لنصوص الموقع البرمجية قراءته. تحتفظ إضافة '
    + 'AI Wallet بحساباتها بعيدًا عن متناول المواقع.',
  signOut: 'تسجيل الخروج',
  failures: {
    declined: 'لقد ألغيت تسجيل الدخول إلى {account}.',
    failed: 'لم يُكمل {account} تسجيل الدخول. أعد المحاولة.',
    expired: 'استغرق تسجيل الدخول إلى {account} وقتًا طويلًا. أعد المحاولة.',
  },
  activeKey: {
    text: 'لقد سجّلت الخروج من هذا الموقع. يظل مفتاحك في {account} يعمل إلى أن تحذفه.',
    link: 'حذف المفتاح في {account}',
  },
  plan: {
    title: 'لا يملك حسابك في TensorPass اشتراكًا بعد',
    text: 'اختر اشتراكًا لتحصل على الإجابة هنا. سؤالك محفوظ وستتم الإجابة عنه فور تفعيل الاشتراك.',
    weekTitle: 'لقد استخدمت الإجابات المجانية لهذا الأسبوع',
    weekText: 'اختر اشتراكًا لتحصل على الإجابة هنا. سؤالك محفوظ وستتم الإجابة عنه فور تفعيل الاشتراك. '
      + 'تعود إجاباتك المجانية يوم الاثنين.',
    choose: 'اختيار {plan}',
    perMonth: '{price} شهريًا',
    waiting: 'أكمل في علامة تبويب TensorPass. ستجيب هذه المحادثة فور تفعيل الاشتراك.',
    failed: 'لم يرسل TensorPass اشتراكاته. أعد المحاولة.',
  },
  free: {
    intro: 'يجيب هذا الموقع مجانًا عن أسئلتك الأولى، دون تسجيل الدخول. تكتب الإجابات نماذج ذكاء اصطناعي مجانية، وقد '
      + 'يستخدم مزوّدوها سؤالك في تدريب نماذجهم.',
    left: 'تبقّى لك {count} من الإجابات المجانية على هذا الموقع',
    leftOne: 'تبقّت لك إجابة مجانية واحدة على هذا الموقع',
    title: 'تابع المحادثة',
    used: 'لقد استخدمت الإجابات المجانية لهذا الموقع. اختر حسابًا للمتابعة.',
    busy: 'الإجابات المجانية متوقفة على هذا الموقع لهذا اليوم. اختر حسابًا للمتابعة.',
    refused: 'الإجابات المجانية غير متوفرة هنا. اختر حسابًا للمتابعة.',
  },
};

const zh: WebAccountWords = {
  connect: builtInConnectMessages.zh,
  signingInTitle: '在 {account} 窗口中继续',
  signingInText: '请在那个窗口中登录。此页面会自动继续。',
  cancel: '取消',
  answers: { tensorpass: '你的 TensorPass 订阅正在回答', openrouter: '你的 OpenRouter 账户正在回答' },
  storedText: '这个网站把你的登录保存在此浏览器中，网站的脚本可以读取它。AI Wallet 扩展把它的账户保存在网站无法触及的地方。',
  signOut: '退出登录',
  failures: {
    declined: '你取消了 {account} 登录。',
    failed: '{account} 未能完成登录。请重试。',
    expired: '{account} 登录耗时过长。请重试。',
  },
  activeKey: {
    text: '你已退出这个网站。你的 {account} 密钥在你删除之前仍然有效。',
    link: '在 {account} 上删除密钥',
  },
  plan: {
    title: '你的 TensorPass 账户还没有订阅',
    text: '选择一个订阅即可在这里获得回答。你的问题会被保留，订阅生效后就会得到回答。',
    weekTitle: '你已用完本周的免费回答',
    weekText: '选择一个订阅即可在这里获得回答。你的问题会被保留，订阅生效后就会得到回答。免费回答将在周一恢复。',
    choose: '选择 {plan}',
    perMonth: '每月 {price}',
    waiting: '请在 TensorPass 标签页中完成。订阅生效后，这个聊天就会回答。',
    failed: 'TensorPass 没有发送订阅信息。请重试。',
  },
  free: {
    intro: '本网站免费回答你的前几个问题，无需登录。回答由免费的 AI 模型撰写，其提供商可能会将你的问题用于训练模型。',
    left: '本网站还剩 {count} 个免费回答',
    leftOne: '本网站还剩 1 个免费回答',
    title: '继续这段对话',
    used: '你已用完本网站的免费回答。请选择一个账户继续。',
    busy: '本网站今天的免费回答已暂停。请选择一个账户继续。',
    refused: '这里无法使用免费回答。请选择一个账户继续。',
  },
};

export const builtInWebMessages: Record<Locale, WebAccountWords> = { en, fr, he, ar, zh };

// A site's own words laid over the built in words of the page's language, set by set, so a word its object leaves out
// shows the built in word. A site that wrote its words for an earlier version lacks the words added since, such as the
// free answers' of 0.1.25, which the modules would otherwise read from an undefined set and stop the page's render.
export function webCopyOf(locale: Locale, own: WebAccountMessages): WebAccountWords {
  const builtIn = builtInWebMessages[locale];
  return {
    ...builtIn,
    ...own,
    answers: { ...builtIn.answers, ...own.answers },
    failures: { ...builtIn.failures, ...own.failures },
    activeKey: { ...builtIn.activeKey, ...own.activeKey },
    plan: { ...builtIn.plan, ...own.plan },
    free: { ...builtIn.free, ...own.free },
    connect: { ...builtIn.connect, ...own.connect },
  };
}

// A message with the account's name in place of `{account}`.
export function withAccount(message: string, accountName: string): string {
  return message.replaceAll('{account}', accountName);
}
