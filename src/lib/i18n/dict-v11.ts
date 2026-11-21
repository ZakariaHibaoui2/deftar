import type { Dict } from "./index";

/**
 * WhatsApp photo receipt + 4-digit PIN: how purchases are confirmed at the counter (sign-up, settings, the shop's
 * counter screen, receipts) and the server messages around it.
 */
export const DICT_V11: Dict = {
  // choosing how purchases are confirmed
  "How purchases are confirmed": { ar: "كيفاش كتأكد الشرية", fr: "Comment les achats sont confirmés" },
  "How will the elder confirm each purchase?": { ar: "كيفاش غادي يأكد الوالد(ة) كل شرية؟", fr: "Comment votre proche confirmera chaque achat ?" },
  "How will you confirm purchases at the shop?": { ar: "كيفاش غادي تأكد الشرية فالحانوت؟", fr: "Comment confirmerez-vous vos achats au magasin ?" },
  "In the app": { ar: "فالتطبيق", fr: "Dans l'application" },
  "You sign each line on your phone with your PIN or fingerprint.": { ar: "كتوقّع كل سطر فالتيليفون ديالك بالرمز السري ولا بالبصمة.", fr: "Vous signez chaque ligne sur votre téléphone avec votre code PIN ou votre empreinte." },
  "SMS code": { ar: "كود SMS", fr: "Code SMS" },
  "SMS code at the counter": { ar: "كود SMS فالحانوت", fr: "Code SMS au comptoir" },
  "You get a 4-digit code by SMS and read it to the shop.": { ar: "كيوصلك كود ديال 4 أرقام فميساج، وكتقراه للحانوت.", fr: "Vous recevez un code à 4 chiffres par SMS et vous le lisez au magasin." },
  "The elder gets a 4-digit code by SMS and reads it to the shop.": { ar: "الوالد(ة) كيوصلو كود ديال 4 أرقام فميساج، وكيقراه للحانوت.", fr: "Votre proche reçoit un code à 4 chiffres par SMS et le lit au magasin." },
  "WhatsApp photo receipt + 4-digit PIN": { ar: "وصل بالتصاور فواتساب + رقم سري ديال 4 أرقام", fr: "Reçu photo WhatsApp + code à 4 chiffres" },
  "Best for elders & visual confirmation: photos of the items, the total, and the PIN to read to the shop.": { ar: "الأحسن للكبار وللي كيتأكد بالعين: تصاور السلعة، المجموع، والرقم اللي كيتقرا للحانوت.", fr: "Idéal pour les aînés et la confirmation visuelle : photos des articles, total et code à lire au magasin." },
  "Each purchase on the elder's karné counts only after the elder gives the code to the shop.": { ar: "كل شرية فالكارني ديال الوالد(ة) ما كتحسب حتى يعطي الكود للحانوت.", fr: "Chaque achat sur le carnet de votre proche ne compte qu'une fois le code donné au magasin." },
  "A purchase on your karné counts only after you confirm it.": { ar: "الشرية فالكارني ديالك ما كتحسب حتى تأكدها.", fr: "Un achat sur votre carnet ne compte qu'une fois confirmé par vous." },
  "Not available yet": { ar: "مازال ما متوفرش", fr: "Pas encore disponible" },

  // WhatsApp number setup
  "Your WhatsApp for purchases": { ar: "الواتساب ديالك للشرية", fr: "Votre WhatsApp pour les achats" },
  "For each purchase you get a photo of the items, the total and a 4-digit PIN. Read the PIN to the shop to approve it.": { ar: "فكل شرية كتوصلك تصويرة ديال السلعة، المجموع ورقم سري ديال 4 أرقام. قرا الرقم للحانوت باش توافق.", fr: "Pour chaque achat, vous recevez une photo des articles, le total et un code à 4 chiffres. Lisez ce code au magasin pour l'approuver." },
  "Photos of the items and a PIN, right in WhatsApp.": { ar: "تصاور السلعة ورقم سري، نيشان فواتساب.", fr: "Les photos des articles et un code, directement sur WhatsApp." },
  "WhatsApp number": { ar: "نمرة الواتساب", fr: "Numéro WhatsApp" },
  "We send a test PIN by WhatsApp to the elder's phone": { ar: "غادي نصيفطو رقم تجريبي فواتساب لتيليفون الوالد(ة)", fr: "Nous envoyons un code test par WhatsApp au téléphone de votre proche" },
  "Send a test PIN on WhatsApp": { ar: "صيفط رقم تجريبي فواتساب", fr: "Envoyer un code test sur WhatsApp" },
  "Send the WhatsApp PIN to the elder": { ar: "صيفط الرقم فواتساب للوالد(ة)", fr: "Envoyer le code WhatsApp à votre proche" },
  "Sent on WhatsApp to": { ar: "تصيفط فواتساب ل", fr: "Envoyé sur WhatsApp au" },
  "Type the 4 digits under the photo.": { ar: "كتب الأرقام 4 اللي تحت التصويرة.", fr: "Tapez les 4 chiffres sous la photo." },
  "Send a new PIN": { ar: "صيفط رقم جديد", fr: "Envoyer un nouveau code" },
  "WhatsApp is ready": { ar: "الواتساب واجد", fr: "WhatsApp est prêt" },
  "Do it later": { ar: "من بعد", fr: "Plus tard" },
  "4-digit WhatsApp PIN": { ar: "الرقم السري ديال واتساب (4 أرقام)", fr: "Code WhatsApp à 4 chiffres" },

  // the WhatsApp message preview (demo / test mode)
  "Preview WhatsApp message": { ar: "شوف ميساج الواتساب", fr: "Aperçu du message WhatsApp" },
  "WhatsApp to {v0} · simulated": { ar: "واتساب ل {v0} · تجريبي", fr: "WhatsApp au {v0} · simulé" },
  "Photo receipt of the items": { ar: "وصل بالتصاور ديال السلعة", fr: "Reçu photo des articles" },

  // the shop's counter screen
  "WhatsApp PIN": { ar: "رقم واتساب", fr: "Code WhatsApp" },
  "Counter code": { ar: "كود الحانوت", fr: "Code du comptoir" },
  "Send {v0} the WhatsApp PIN for {v1}": { ar: "صيفط ل{v0} الرقم ديال واتساب ديال {v1}", fr: "Envoyer à {v0} le code WhatsApp pour {v1}" },
  "They get a WhatsApp photo of the items and a 4-digit PIN to read to you. Nothing counts until you type it.": { ar: "كيوصلهم فواتساب تصويرة ديال السلعة ورقم ديال 4 أرقام يقراوه ليك. والو ما كيتحسب حتى تكتبو.", fr: "Ils reçoivent sur WhatsApp une photo des articles et un code à 4 chiffres à vous lire. Rien ne compte tant que vous ne l'avez pas tapé." },
  "They get a 4-digit SMS code and read it to you. Nothing counts until you type it.": { ar: "كيوصلهم كود SMS ديال 4 أرقام ويقراوه ليك. والو ما كيتحسب حتى تكتبو.", fr: "Ils reçoivent un code SMS à 4 chiffres et vous le lisent. Rien ne compte tant que vous ne l'avez pas tapé." },
  "Ask {v0} for the WhatsApp PIN": { ar: "طلب من {v0} الرقم ديال واتساب", fr: "Demandez le code WhatsApp à {v0}" },
  "Sent to {v0}'s WhatsApp": { ar: "تصيفط للواتساب ديال {v0}", fr: "Envoyé sur le WhatsApp de {v0}" },
  "Ask them to read the 4 digits under the product photo.": { ar: "قول ليه يقرا الأرقام 4 اللي تحت تصويرة السلعة.", fr: "Demandez-lui de lire les 4 chiffres sous la photo des produits." },
  "WhatsApp couldn't be used, so the code went by SMS.": { ar: "الواتساب ما خدمش، الكود مشى فميساج.", fr: "WhatsApp n'a pas pu être utilisé : le code est parti par SMS." },
  "Resend WhatsApp": { ar: "عاود صيفط فواتساب", fr: "Renvoyer sur WhatsApp" },
  "Resend WhatsApp in {v0} s": { ar: "عاود صيفط فواتساب من دابا {v0} ث", fr: "Renvoyer sur WhatsApp dans {v0} s" },
  "Send the code by SMS instead": { ar: "صيفط الكود فميساج بلاصتو", fr: "Envoyer le code par SMS à la place" },
  "{v0} is on the karné.": { ar: "{v0} تزاد فالكارني.", fr: "{v0} est sur le carnet." },

  // statuses and receipts
  "Waiting for the WhatsApp PIN": { ar: "كنتسناو الرقم ديال واتساب", fr: "En attente du code WhatsApp" },
  " · waiting for the WhatsApp PIN": { ar: " · كنتسناو الرقم ديال واتساب", fr: " · en attente du code WhatsApp" },
  "Confirmed · WhatsApp PIN": { ar: "تأكدات · رقم واتساب", fr: "Confirmé · code WhatsApp" },
  "Confirmed with the WhatsApp PIN": { ar: "تأكدات بالرقم ديال واتساب", fr: "Confirmé avec le code WhatsApp" },
  "Confirmed with the SMS code": { ar: "تأكدات بكود SMS", fr: "Confirmé avec le code SMS" },
  " · confirmed with the WhatsApp PIN": { ar: " · تأكدات بالرقم ديال واتساب", fr: " · confirmé avec le code WhatsApp" },
  " · confirmed with the SMS code": { ar: " · تأكدات بكود SMS", fr: " · confirmé avec le code SMS" },
  "Not added: the WhatsApp PIN was not given in time": { ar: "ما تزادتش: الرقم ديال واتساب ما تعطاش فالوقت", fr: "Non ajouté : le code WhatsApp n'a pas été donné à temps" },

  // server messages
  "WhatsApp isn't available yet. Choose the SMS code for now.": { ar: "الواتساب مازال ما متوفرش. ختار كود SMS دابا.", fr: "WhatsApp n'est pas encore disponible. Choisissez le code SMS pour l'instant." },
  "This number can't get WhatsApp messages. Choose the SMS code.": { ar: "هاد النمرة ما كتوصلهاش رسائل واتساب. ختار كود SMS.", fr: "Ce numéro ne peut pas recevoir de messages WhatsApp. Choisissez le code SMS." },
  "This number can't get WhatsApp messages.": { ar: "هاد النمرة ما كتوصلهاش رسائل واتساب.", fr: "Ce numéro ne peut pas recevoir de messages WhatsApp." },
  "We couldn't send the WhatsApp message. Try again, or choose the SMS code.": { ar: "ما قدرناش نصيفطو ميساج واتساب. عاود جرب، ولا ختار كود SMS.", fr: "Le message WhatsApp n'a pas pu partir. Réessayez ou choisissez le code SMS." },
  "We couldn't send the WhatsApp message. Try again in a moment.": { ar: "ما قدرناش نصيفطو ميساج واتساب. عاود جرب من بعد شوية.", fr: "Le message WhatsApp n'a pas pu partir. Réessayez dans un instant." },
  "Enter a Moroccan mobile number (06… or 07…) that has WhatsApp": { ar: "دخل نمرة مغربية (06… ولا 07…) فيها واتساب", fr: "Entrez un numéro mobile marocain (06… ou 07…) qui a WhatsApp" },
  "Choose how purchases are confirmed": { ar: "ختار كيفاش تتأكد الشرية", fr: "Choisissez comment les achats sont confirmés" },
  "An elder's purchases are confirmed with a code on the elder's phone": { ar: "الشرية ديال الوالد(ة) كتأكد بكود فالتيليفون ديالو(ها)", fr: "Les achats d'un aîné sont confirmés par un code sur son téléphone" },
  "Add and verify a phone number first": { ar: "زيد نمرة التيليفون وأكدها قبل", fr: "Ajoutez et vérifiez d'abord un numéro de téléphone" },
  "Only a customer account can do this": { ar: "غير حساب ديال زبون اللي يقدر يدير هادشي", fr: "Seul un compte client peut faire cela" },
  "There's no phone number to text the code to.": { ar: "ما كايناش نمرة نصيفطو ليها الكود.", fr: "Il n'y a pas de numéro auquel envoyer le code." },
  "We couldn't send the SMS. Try again in a moment.": { ar: "ما قدرناش نصيفطو الميساج. عاود جرب من بعد شوية.", fr: "Le SMS n'a pas pu partir. Réessayez dans un instant." },
  "This purchase needs a connection: the customer confirms it with a WhatsApp PIN": { ar: "هاد الشرية خاصها الكونيكسيون: الزبون كيأكدها برقم واتساب", fr: "Cet achat nécessite une connexion : le client le confirme avec un code WhatsApp" },
  "This karné has no phone to send the code to": { ar: "هاد الكارني ما عندوش تيليفون نصيفطو ليه الكود", fr: "Ce carnet n'a pas de téléphone pour recevoir le code" },
};
