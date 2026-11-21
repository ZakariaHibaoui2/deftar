import type { Dict } from "./index";

/**
 * Close Elder accounts: choosing the account type, the elder's phone check at sign-up, the shop's counter code
 * (the elder reads a 4-digit SMS code aloud), the caregiver's managed karné, and their server messages.
 */
export const DICT_V8: Dict = {
  // account type, after "I'm a customer"
  "Whose karné is it?": { ar: "ديال شكون هاد الكارني؟", fr: "À qui est ce carnet ?" },
  "Choose the kind of customer account.": { ar: "ختار نوع الحساب ديال الزبون.", fr: "Choisissez le type de compte client." },
  "Personal Account": { ar: "حساب شخصي", fr: "Compte personnel" },
  "My own karné, wallet, and receipts": { ar: "الكارني، البزطام والوصولات ديالي أنا", fr: "Mon propre carnet, mon portefeuille et mes reçus" },
  "Close Elder Account": { ar: "حساب الوالدين والكبار", fr: "Compte d'un proche âgé" },
  "Manage & pay the karné for an elderly parent or relative": { ar: "سيّر وخلّص الكارني ديال الواليد ولا شي حد كبير من العائلة", fr: "Gérez et payez le carnet d'un parent ou d'un proche âgé" },
  "Your own karné, or one you run for an elder in your family?": { ar: "الكارني ديالك، ولا واحد كتسيّرو لشي حد كبير فالعائلة؟", fr: "Votre carnet, ou celui que vous gérez pour un aîné de la famille ?" },
  "For an elder's karné, every purchase is confirmed at the counter with a code texted to the elder's phone.": {
    ar: "فالكارني ديال الكبير، كل شرية كتأكّد فالحانوت بكود كيوصل فSMS للتيليفون ديالو.",
    fr: "Pour le carnet d'un aîné, chaque achat est confirmé au comptoir avec un code envoyé par SMS sur son téléphone.",
  },
  // step A: the elder
  "First the elder's phone: a basic phone is enough.": { ar: "اللول التيليفون ديال الكبير: تيليفون عادي كافي.", fr: "D'abord le téléphone de l'aîné : un simple téléphone suffit." },
  "The elder's details": { ar: "المعلومات ديال الكبير", fr: "Les informations de l'aîné" },
  "Step 1 of 2. We text a 4-digit code to the elder's phone to check it works and that they agree.": {
    ar: "المرحلة 1 من 2. كنصيفطو كود ديال 4 أرقام للتيليفون ديال الكبير باش نتأكدو بلي خدام وبلي موافق.",
    fr: "Étape 1 sur 2. Nous envoyons un code à 4 chiffres sur le téléphone de l'aîné pour vérifier qu'il fonctionne et qu'il est d'accord.",
  },
  "Elder's name or nickname": { ar: "سمية الكبير ولا اللقب ديالو", fr: "Nom ou surnom de l'aîné" },
  "e.g. Hajj Ahmed": { ar: "مثلا: الحاج أحمد", fr: "ex. Hajj Ahmed" },
  "Elder's mobile number": { ar: "النمرة ديال الكبير", fr: "Numéro de mobile de l'aîné" },
  "A basic button phone is enough. At the shop, the elder reads the code from the SMS to approve each purchase.": {
    ar: "تيليفون عادي بالبوطونات كافي. فالحانوت، الكبير كيقرا الكود من SMS باش يوافق على كل شرية.",
    fr: "Un simple téléphone à touches suffit. À la boutique, l'aîné lit le code du SMS pour approuver chaque achat.",
  },
  "Text the code to the elder": { ar: "صيفط الكود للكبير", fr: "Envoyer le code à l'aîné" },
  "Ask the elder to read you the 4 digits.": { ar: "طلب من الكبير يقرا ليك 4 الأرقام.", fr: "Demandez à l'aîné de vous lire les 4 chiffres." },
  "Enter the elder's code": { ar: "دخّل الكود ديال الكبير", fr: "Saisissez le code de l'aîné" },
  "Sent by SMS to": { ar: "تصيفط فSMS ل", fr: "Envoyé par SMS au" },
  ". Valid 5 minutes, 3 tries.": { ar: ". صالح 5 دقايق، 3 محاولات.", fr: ". Valable 5 minutes, 3 essais." },
  "Elder's 4-digit code": { ar: "الكود ديال الكبير (4 أرقام)", fr: "Code à 4 chiffres de l'aîné" },
  "4-digit code": { ar: "كود ديال 4 أرقام", fr: "Code à 4 chiffres" },
  // step B: the caregiver
  "{v0}'s phone is verified": { ar: "التيليفون ديال {v0} تأكّد", fr: "Le téléphone de {v0} est vérifié" },
  "Now you, the caregiver": { ar: "دابا دورك، اللي كيتهلّا فالكبير", fr: "Maintenant vous, l'aidant" },
  "Step 2 of 2. Your own phone or Gmail: receipts and alerts for the elder's karné come to you.": {
    ar: "المرحلة 2 من 2. التيليفون ولا Gmail ديالك نتا: الوصولات والتنبيهات ديال الكارني ديال الكبير كيوصلو ليك.",
    fr: "Étape 2 sur 2. Votre propre téléphone ou Gmail : les reçus et alertes du carnet de l'aîné vous arrivent.",
  },
  "Create the elder's karné": { ar: "حلّ الكارني ديال الكبير", fr: "Créer le carnet de l'aîné" },
  "Your relationship to {v0} (optional, e.g. son)": { ar: "شنو كتجي ل{v0} (اختياري، مثلا: ولدو)", fr: "Votre lien avec {v0} (facultatif, ex. fils)" },
  "This phone or email already has a Deftar account. Use another one of yours for the elder's karné (your email if you signed up with your phone, or the other way round).": {
    ar: "هاد التيليفون ولا الإيميل عندو ديجا حساب فدفتر. استعمل واحد آخر ديالك للكارني ديال الكبير (الإيميل إلا تسجلتي بالتيليفون، ولا العكس).",
    fr: "Ce téléphone ou cet e-mail a déjà un compte Deftar. Utilisez un autre de vos contacts pour le carnet de l'aîné (votre e-mail si vous vous êtes inscrit avec votre téléphone, ou l'inverse).",
  },
  // shop: the counter code
  "Elder · SMS code": { ar: "كبير · كود SMS", fr: "Aîné · code SMS" },
  "Text {v0} the code for {v1}": { ar: "صيفط ل{v0} الكود ديال {v1}", fr: "Envoyer à {v0} le code pour {v1}" },
  "Elder's karné: they get a 4-digit SMS code and read it to you. Nothing counts until you type it.": {
    ar: "كارني ديال كبير: كيوصلو كود ديال 4 أرقام فSMS وكيقراه ليك. حتى حاجة ما كتحسب حتى تكتبو.",
    fr: "Carnet d'un aîné : il reçoit un code SMS à 4 chiffres et vous le lit. Rien ne compte avant que vous le saisissiez.",
  },
  "Elder's SMS code": { ar: "كود SMS ديال الكبير", fr: "Code SMS de l'aîné" },
  "Ask {v0} for the code": { ar: "طلب الكود من {v0}", fr: "Demandez le code à {v0}" },
  "A 4-digit code for {v0} was sent by SMS to": { ar: "تصيفط كود ديال 4 أرقام على {v0} فSMS ل", fr: "Un code à 4 chiffres pour {v0} a été envoyé par SMS au" },
  "Type the code they read out to you.": { ar: "كتب الكود اللي قرا ليك.", fr: "Saisissez le code qu'il vous lit." },
  "{v0} tries left": { ar: "بقاو {v0} محاولات", fr: "{v0} essais restants" },
  "Resend SMS": { ar: "عاود صيفط SMS", fr: "Renvoyer le SMS" },
  "Resend SMS in {v0} s": { ar: "عاود صيفط SMS من بعد {v0} ث", fr: "Renvoyer le SMS dans {v0} s" },
  "Confirmed by {v0}": { ar: "أكّدها {v0}", fr: "Confirmé par {v0}" },
  "{v0} is on the karné. The caregiver got the receipt.": { ar: "{v0} تزادت فالكارني. اللي كيتهلّا فيه توصّل بالوصل.", fr: "{v0} est sur le carnet. L'aidant a reçu le reçu." },
  "The code expired": { ar: "الكود سالا", fr: "Le code a expiré" },
  "Purchase not added": { ar: "الشرية ما تزادتش", fr: "Achat non ajouté" },
  "Nothing was added to the karné. Ring up the items again to send a new code.": {
    ar: "حتى حاجة ما تزادت فالكارني. عاود دخّل السلعة باش يتصيفط كود جديد.",
    fr: "Rien n'a été ajouté au carnet. Saisissez à nouveau les articles pour envoyer un nouveau code.",
  },
  // statuses
  "Waiting for the elder's SMS code": { ar: "كيتسنى الكود ديال SMS من الكبير", fr: "En attente du code SMS de l'aîné" },
  "Confirmed with the elder's SMS code": { ar: "تأكّدات بالكود ديال SMS ديال الكبير", fr: "Confirmé avec le code SMS de l'aîné" },
  "Not added: the elder's code was not given in time": { ar: "ما تزادتش: الكود ديال الكبير ما تعطاش فالوقت", fr: "Non ajouté : le code de l'aîné n'a pas été donné à temps" },
  " · waiting for the elder's SMS code": { ar: " · كيتسنى الكود ديال الكبير", fr: " · en attente du code de l'aîné" },
  " · expired, not added": { ar: " · سالا، ما تزادش", fr: " · expiré, non ajouté" },
  " · confirmed by the elder's code": { ar: " · تأكّد بالكود ديال الكبير", fr: " · confirmé par le code de l'aîné" },
  // the caregiver's space
  "Managed karné · {v0}": { ar: "كارني كتسيّرو · {v0}", fr: "Carnet géré · {v0}" },
  "You manage and pay this karné. Each purchase is confirmed by an SMS code on the elder's phone.": {
    ar: "هاد الكارني كتسيّرو وكتخلّصو. كل شرية كتأكّد بكود SMS فالتيليفون ديال الكبير.",
    fr: "Vous gérez et payez ce carnet. Chaque achat est confirmé par un code SMS sur le téléphone de l'aîné.",
  },
  // server messages
  "Enter the elder's Moroccan mobile number (06… or 07…)": { ar: "دخّل النمرة المغربية ديال الكبير (06… ولا 07…)", fr: "Saisissez le numéro marocain de l'aîné (06… ou 07…)" },
  "Enter the elder's name (2 to 40 characters)": { ar: "دخّل السمية ديال الكبير (من 2 حتى 40 حرف)", fr: "Saisissez le nom de l'aîné (2 à 40 caractères)" },
  "We couldn't send the SMS to the elder's phone. Try again in a moment.": { ar: "ما قدرناش نصيفطو SMS للتيليفون ديال الكبير. عاود جرّب من بعد شوية.", fr: "Impossible d'envoyer le SMS au téléphone de l'aîné. Réessayez dans un instant." },
  "This code can't be used any more. Ask for a new one.": { ar: "هاد الكود ما بقاش صالح. طلب واحد جديد.", fr: "Ce code ne peut plus être utilisé. Demandez-en un nouveau." },
  "No code is waiting for this purchase": { ar: "ما كاين حتى كود كيتسنى هاد الشرية", fr: "Aucun code n'attend pour cet achat" },
  "The code expired. The purchase was not added.": { ar: "الكود سالا. الشرية ما تزادتش.", fr: "Le code a expiré. L'achat n'a pas été ajouté." },
  "Too many wrong codes. The purchase was not added.": { ar: "بزاف ديال الكودات غالطين. الشرية ما تزادتش.", fr: "Trop de codes erronés. L'achat n'a pas été ajouté." },
  "This karné has no elder phone to send the code to": { ar: "هاد الكارني ما فيهش تيليفون ديال الكبير باش نصيفطو ليه الكود", fr: "Ce carnet n'a pas de téléphone d'aîné où envoyer le code" },
  "This purchase can no longer be confirmed": { ar: "هاد الشرية ما بقاتش تقدر تتأكّد", fr: "Cet achat ne peut plus être confirmé" },
  "An elder's purchase needs a connection: the elder confirms it with an SMS code": { ar: "الشرية ديال الكبير خاصها الكونيكسيون: الكبير كيأكّدها بكود SMS", fr: "L'achat d'un aîné nécessite une connexion : l'aîné le confirme avec un code SMS" },
  "The elder's phone check expired. Start again.": { ar: "التحقق من التيليفون ديال الكبير سالا. عاود من اللول.", fr: "La vérification du téléphone de l'aîné a expiré. Recommencez." },
  "A shop account can't manage an elder's karné": { ar: "حساب الحانوت ما يقدرش يسيّر الكارني ديال كبير", fr: "Un compte boutique ne peut pas gérer le carnet d'un aîné" },
  "Use your own phone or email, not the elder's": { ar: "استعمل التيليفون ولا الإيميل ديالك، ماشي ديال الكبير", fr: "Utilisez votre propre téléphone ou e-mail, pas celui de l'aîné" },
  // activity log (console)
  "Credit {amount} for {name}, awaiting the elder's SMS code": { ar: "كريدي {amount} ل{name}، كيتسنى الكود ديال SMS ديال الكبير", fr: "Crédit {amount} pour {name}, en attente du code SMS de l'aîné" },
  "{name} confirmed {amount} with the SMS code": { ar: "{name} أكّد {amount} بالكود ديال SMS", fr: "{name} a confirmé {amount} avec le code SMS" },
  "A {amount} purchase for {name} expired without the SMS code": { ar: "شرية ديال {amount} ل{name} سالات بلا الكود ديال SMS", fr: "Un achat de {amount} pour {name} a expiré sans le code SMS" },
  "A {amount} purchase for {name} was cancelled": { ar: "شرية ديال {amount} ل{name} تلغات", fr: "Un achat de {amount} pour {name} a été annulé" },
};
