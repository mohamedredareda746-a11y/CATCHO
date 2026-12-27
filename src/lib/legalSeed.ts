import type { LegalPage } from "./types";
import { uid } from "./logic";

/**
 * Seed legal documentation for Catch.
 * IMPORTANT: these texts structure Catch's actual operational model so a
 * Moroccan legal professional can review them. They do NOT claim legal
 * compliance. `reviewStatus: "pending"` makes the public pages display a
 * "under legal review" notice until counsel validates. Items in
 * `validationNotes` are admin-only flags (never rendered publicly).
 * Bracketed placeholders [ … ] must be completed with the operator's real
 * registration data before public launch.
 */
const P = (
  slug: string, tFr: string, tEn: string, tAr: string,
  fr: string, en: string, ar: string, notes: string,
): LegalPage => ({
  id: uid(), slug,
  title: { fr: tFr, en: tEn, ar: tAr },
  body: { fr, en, ar },
  status: "published", reviewStatus: "pending",
  validationNotes: notes,
  updatedAt: new Date().toISOString(), updatedBy: "system (seed)",
});

export function seedLegalPages(at: string): LegalPage[] {
  const pages: LegalPage[] = [
    P("conditions-generales", "Conditions générales d'utilisation", "Terms of Use", "شروط الاستخدام",
`## 1. Objet de la plateforme
Catch est une place de marché en ligne mise en relation entre des vendeurs professionnels indépendants (« les Marchands ») et des acheteurs (« les Clients »). Catch exploite la plateforme technique, le catalogue, le panier et le suivi de commandes. Les produits et services proposés sont vendus par les Marchands, qui en sont seuls responsables.

## 2. Responsabilités respectives
Catch est responsable du fonctionnement de la plateforme, de l'affichage des informations transmises par les Marchands et du traitement des commandes selon les choix effectués sur le site. Chaque Marchand est responsable de ses produits, de leurs descriptions, de leurs prix, de leur conformité, de leur expédition ou remise, et du service après-vente de ses propres articles. Catch n'est pas le vendeur des produits listés, sauf mention contraire explicite sur la fiche produit.

## 3. Compte client et marchand
L'accès à certaines fonctions (commande, espace marchand) nécessite un compte. L'utilisateur s'engage à fournir des informations exactes et à conserver la confidentialité de ses identifiants. Catch peut suspendre un compte en cas d'usage contraire aux présentes conditions ou à la législation applicable.

## 4. Commandes et prix
Les prix sont affichés en dirhams marocains (MAD), taxes comprises, sauf mention contraire. Le Client reçoit une confirmation détaillée de sa commande. Le contrat de vente est conclu entre le Client et le Marchand concerné ; Catch transmet la commande au Marchand et assure le suivi technique.

## 5. Produits interdits et contrefaçons
La vente de produits contrefaits, illicites ou dangereux est interdite. Tout produit signalé peut être retiré après vérification.

## 6. Modification des conditions
Catch peut mettre à jour ces conditions. La version applicable est celle publiée sur cette page à la date de la commande.`,
`## 1. Purpose
Catch is an online marketplace connecting independent merchants with buyers. Products are sold by the merchants, who are solely responsible for them. Catch operates the platform, catalogue, cart and order tracking.

## 2. Responsibilities
Catch is responsible for the platform's operation and order processing. Each merchant is responsible for its products, descriptions, pricing, compliance, fulfilment and after-sales for its own items.

## 3. Orders & prices
Prices are shown in Moroccan dirhams (MAD). The sales contract is concluded between the buyer and the merchant; Catch transmits the order and provides technical tracking.`,
`## 1. الغرض
Catch منصة سوق إلكترونية تربط بين تجار مستقلين ومشترين. المنتجات تُباع من طرف التجار، وهم المسؤولون وحدهم عنها. تدير Catch المنصة والكتالوج وسلة الشراء وتتبع الطلبات.

## 2. المسؤوليات
Catch مسؤولة عن تشغيل المنصة ومعالجة الطلبات. كل تاجر مسؤول عن منتجاته وأوصافها وأثمنتها ومطابقتها وتوصيلها وخدمة ما بعد البيع الخاصة به.

## 3. الطلبات والأثمنة
تُعرض الأثمنة بالدرهم المغربي. يُبرم عقد البيع بين المشتري والتاجر المعني، وتقوم Catch بتحويل الطلب وتتبعه تقنياً.`,
`[À VALIDER] Mentions légales de l'exploitant (raison sociale, RC, IF, adresse, directeur de publication) à compléter. [À VALIDER] Clause de responsabilité/limitation adaptée au droit marocain. [À VALIDER] Âge minimum et capacité contractuelle. [À VALIDER] Procédure de résiliation des comptes marchands.`),

    P("confidentialite", "Politique de confidentialité", "Privacy Policy", "سياسة الخصوصية",
`## 1. Données collectées
Catch collecte les données nécessaires au fonctionnement du service : identité et coordonnées du compte, informations de commande et de livraison (nom, téléphone, ville, adresse), historique de commandes, messages échangés via la plateforme et données techniques (cookies fonctionnels, journaux de connexion). Catch ne collecte pas les données bancaires : le paiement est effectué en espèces à la livraison (COD) pendant la phase pilote.

## 2. Finalités
Ces données servent à : créer et gérer les comptes, traiter et livrer les commandes, assurer le suivi et le service client, prévenir la fraude, et améliorer la plateforme à partir de statistiques d'usage pseudonymisées.

## 3. Destinataires
Les données d'une commande sont transmises au Marchand concerné et, le cas échéant, au livreur chargé de la remise. Catch ne vend pas les données personnelles et ne les partage pas à des fins publicitaires avec des tiers.

## 4. Durée de conservation
Les données sont conservées pendant la durée nécessaire aux finalités ci-dessus et aux obligations légales applicables (notamment comptables), puis archivées ou supprimées selon les durées en vigueur.

## 5. Vos droits
Conformément à la loi n° 09-08 relative à la protection des personnes physiques à l'égard du traitement des données à caractère personnel, vous disposez d'un droit d'accès, de rectification et d'opposition sur vos données. Pour exercer vos droits, contactez-nous via la page Réclamations et support. Une vérification d'identité peut être demandée.

## 6. Sécurité
Catch met en œuvre des mesures techniques et organisationnelles (accès contrôlés par rôles, chiffrement des mots de passe, journaux d'audit) pour protéger les données. Aucun système n'est infaillible ; tout incident significatif fera l'objet d'une gestion prioritaire.`,
`## 1. Data we collect
Account identity and contact details, order and delivery information (name, phone, city, address), order history, platform messages and technical data (functional cookies, connection logs). No bank data is collected: payment is cash on delivery during the pilot.

## 2. Purposes & recipients
Data is used to operate accounts and orders, deliver purchases, provide support, prevent fraud and improve the platform. Order data goes to the relevant merchant and, if applicable, the delivery courier. We do not sell personal data.

## 3. Your rights
Under Moroccan Law 09-08 you have rights of access, rectification and objection. Contact us via the Complaints & Support page.`,
`## 1. البيانات المجمعة
بيانات الحساب والاتصال، ومعلومات الطلب والتوصيل (الاسم، الهاتف، المدينة، العنوان)، وسجل الطلبات، والرسائل المتبادلة عبر المنصة، والبيانات التقنية. لا يتم جمع أي بيانات بنكية: الدفع نقداً عند الاستلام خلال المرحلة التجريبية.

## 2. الأغراض والمستلمون
تُستعمل البيانات لتشغيل الحسابات والطلبات والتوصيل والدعم ومكافحة الاحتيال وتحسين المنصة. تُرسل بيانات الطلب إلى التاجر المعني وإلى عامل التوصيل عند الاقتضاء. لا نبيع البيانات الشخصية.

## 3. حقوقكم
طبقاً للقانون المغربي 09-08، لكم حقوق الولوج والتصحيح والاعتراض. راسلونا عبر صفحة الشكاوى والدعم.`,
`[À VALIDER] Déclaration CNDP / formalités loi 09-08 et base légale de chaque traitement. [À VALIDER] Durées de conservation précises par catégorie. [À VALIDER] Transferts éventuels hors du Maroc (hébergement). [À VALIDER] Procédure d'exercice des droits et délais de réponse. Coordonnées du responsable de traitement à compléter.`),

    P("cookies", "Politique relative aux cookies", "Cookie Policy", "سياسة ملفات تعريف الارتباط",
`## 1. Cookies utilisés
Catch utilise uniquement des cookies fonctionnels nécessaires au service : session de connexion, panier (identifiant invité), préférences de langue et de ville, attribution QR/campagnes (suivi de l'origine d'une visite pendant 30 jours) et sécurité (limitation des tentatives de connexion).

## 2. Finalités
Ces cookies permettent : de vous maintenir connecté, de conserver votre panier, d'afficher le site dans votre langue, et d'attribuer correctement les commandes issues d'un QR code ou d'un lien de campagne aux boutiques concernées.

## 3. Publicité et mesure d'audience tierce
Pendant la phase pilote, Catch n'utilise pas de cookies publicitaires ni d'outils de mesure d'audience de tiers. Si des outils tiers sont ajoutés ultérieurement, cette page sera mise à jour et votre consentement sera recueilli selon les règles applicables.

## 4. Gestion des cookies
Vous pouvez configurer votre navigateur pour bloquer ou supprimer les cookies. Le blocage des cookies fonctionnels peut empêcher l'utilisation du panier, de la connexion et du paiement au comptant à la livraison.`,
`## 1. Cookies we use
Only functional cookies required for the service: login session, cart identifier, language and city preferences, QR/campaign attribution (30 days), and security rate-limiting.

## 2. Third parties
During the pilot, no advertising or third-party analytics cookies are used. This page will be updated if that changes.

## 3. Managing cookies
You can block or delete cookies in your browser; blocking functional cookies may break the cart, login and checkout.`,
`## 1. ملفات تعريف الارتباط المستعملة
فقط ملفات وظيفية ضرورية: جلسة الولوج، سلة الشراء، تفضيلات اللغة والمدينة، تتبع مصدر الزيارة عبر QR/الحملات (30 يوماً)، والأمن.

## 2. أطراف ثالثة
خلال المرحلة التجريبية، لا نستعمل ملفات إعلانية ولا أدوات قياس من أطراف ثالثة.

## 3. إدارتها
يمكنكم حظر أو حذف ملفات تعريف الارتباط من المتصفح، لكن ذلك قد يعطّل السلة والولوج والدفع.`,
`[À VALIDER] Information/consentement cookies adapté au cadre marocain (pas de régime équivalent RGPD/ePrivacy — confirmer l'obligation de bandeau). [À VALIDER] Liste exhaustive des traceurs si analytics tiers ajouté.`),

    P("retours-remboursements", "Retours et remboursements", "Returns & Refunds", "المرتجعات والتعويضات",
`## 1. Principe
Chaque Marchand publie sa politique de retour sur sa boutique et sur chaque fiche produit (délai, motifs acceptés, état du produit). Catch facilite la demande de retour depuis « Mes commandes » et transmet la demande au Marchand.

## 2. Produits concernés
Les produits défectueux, endommagés à la réception ou non conformes à la description peuvent être retournés selon la politique affichée du Marchand et la réglementation applicable. Certains produits peuvent être exclus (raison d'hygiène ou de sécurité après ouverture, produits personnalisés, denrées périssables) : l'exclusion applicable est indiquée sur la fiche produit ou la politique du Marchand.

## 3. Procédure
Depuis le suivi de commande, sélectionnez l'article et le motif, puis suivez l'état de votre demande (approuvée, reçue, remboursée). Le Marchand contrôle le produit retourné avant remboursement. Catch peut intervenir en médiation en cas de désaccord.

## 4. Remboursement
Le remboursement couvre le montant effectivement payé pour l'article (promotion déduite), selon les modalités prévues à la page Paiement. Le remboursement d'un article livré, retourné et accepté est enregistré sur la commande ; les frais de livraison initiaux sont traités conformément à la politique affichée et à la réglementation applicable.`,
`## 1. Principle
Each merchant publishes its return policy on its shop and product pages. Catch provides the return request flow from "My orders" and transmits it to the merchant.

## 2. Process
Select the item and reason, then track the request. The merchant inspects the returned item before any refund. Catch may mediate in case of disagreement.

## 3. Refunds
Refunds cover the amount actually paid for the item (promotion deducted) under the Payment Policy.`,
`## 1. المبدأ
ينشر كل تاجر سياسة الإرجاع الخاصة به في متجره وعلى صفحات منتجاته. توفر Catch مسار طلب الإرجاع من «طلباتي» وتنقله إلى التاجر.

## 2. المسار
اختر المنتج والسبب وتابع حالة طلبك. يفحص التاجر المنتج المرتجع قبل أي تعويض. يمكن لـ Catch التوسط عند الخلاف.

## 3. التعويض
يشمل التعويض المبلغ المدفوع فعلياً عن المنتج (بعد خصم العروض) وفق سياسة الدفع.`,
`[À VALIDER] Délai légal de rétractation applicable au Maroc (14 jours ? exceptions) et articulation avec les politiques marchands. [À VALIDER] Sort des frais de livraison retour/remboursement. [À VALIDER] Produits exclus de droit (hygiène, personnalisés, périssables).`),

    P("livraison-expedition", "Livraison et expédition", "Delivery & Shipping", "التوصيل والشحن",
`## 1. Modes de remise proposés
Selon la boutique, une commande peut être : retirée en boutique (code de retrait à présenter), livrée par le Marchand lui-même, livrée par Catch (coursier), ou confiée à un prestataire tiers. Les modes disponibles sont indiqués avant le paiement pour chaque boutique.

## 2. Frais et délais
Les frais de livraison sont calculés selon la ville de destination et, le cas échéant, la gratuité à partir d'un seuil de commande affiché avant le paiement. Les délais estimés sont indicatifs et dépendent du Marchand et du transporteur ; les retards significatifs sont signalés dans le suivi de commande.

## 3. Réception et contrôles
À la livraison, vérifiez l'état du colis. Pour les livraisons effectuées par un coursier Catch ou un prestataire, un code de confirmation peut être demandé au moment de la remise. Conservez les preuves (photos) en cas d'anomalie et signalez-la rapidement depuis le suivi de commande.

## 4. Zones
La couverture de livraison peut varier par boutique et méthode. Si votre ville n'est pas couverte par un mode choisi, ce mode ne sera pas proposé à la confirmation.`,
`## 1. Fulfilment methods
Depending on the shop: in-store pickup (collection code), merchant delivery, Catch courier, or a third-party carrier. Available methods are shown before payment.

## 2. Fees & timing
Delivery fees depend on the destination city and may be free above a displayed threshold. Estimates are indicative.

## 3. Receipt
Check your parcel on delivery and report any issue quickly from order tracking.`,
`## 1. طرق التسليم
حسب المتجر: الاستلام من المحل (رمز الاستلام)، توصيل التاجر بنفسه، توصيل Catch، أو شركة نقل خارجية. تُعرض الطرق المتاحة قبل الدفع.

## 2. الرسوم والآجال
تعتمد رسوم التوصيل على مدينة الوجهة وقد تكون مجانية فوق حد معين للطلب. الآجال تقديرية.

## 3. الاستلام
تحققوا من حالة الطرد عند الاستلام وأبلغوا عن أي مشكل بسرعة من تتبع الطلب.`,
`[À VALIDER] Engagement de délai et conséquences du retard (droit marocain). [À VALIDER] Zones et tarifs affichés vs seuils de gratuité (valeurs par boutique dans l'espace marchand). [À VALIDER] Règles de preuve de livraison et codes OTP.`),

    P("paiement", "Politique de paiement", "Payment Policy", "سياسة الدفع",
`## 1. Paiement à la livraison (COD)
Pendant la phase pilote, Catch fonctionne en paiement à la livraison : vous payez en espèces au moment de la remise du produit (ou au retrait en boutique). Aucune donnée bancaire n'est collectée ni conservée par Catch pendant cette phase.

## 2. Montants dus
Le montant à régler correspond au total affiché à la confirmation : sous-total des articles, promotions éventuelles déduites, plus les frais de livraison applicables. Préparez le montant exact si possible ; le livreur ou la boutique confirme le montant dû avant l'encaissement.

## 3. Remboursements
Lorsqu'un retour est accepté, le remboursement du montant payé pour l'article est traité selon la politique du Marchand et enregistré sur la commande. Les modalités pratiques (remise contre espèces, avoir, autre moyen convenu avec le Marchand) sont confirmées avec vous par le Marchand ou le support Catch.

## 4. Paiement en ligne (à venir)
Le paiement en ligne n'est pas activé pendant le pilote. S'il est activé ultérieurement, il sera opéré par un prestataire de paiement agréé et cette page sera mise à jour avant activation.`,
`## 1. Cash on delivery (COD)
During the pilot, payment is made in cash at delivery or pickup. Catch collects no bank data in this phase.

## 2. Amount due
The amount is the confirmed total: items subtotal, minus any promotion, plus applicable delivery fees.

## 3. Refunds & online payment
Accepted refunds are recorded on the order. Online payment is not enabled during the pilot and will only launch with a licensed payment provider.`,
`## 1. الدفع عند الاستلام (COD)
خلال المرحلة التجريبية، يتم الدفع نقداً عند التسليم أو الاستلام من المحل. لا تجمع Catch أي بيانات بنكية في هذه المرحلة.

## 2. المبلغ المستحق
هو المجموع المؤكد: المجموع الفرعي للمنتجات ناقص العروض إن وجدت زائد رسوم التوصيل المطبقة.

## 3. التعويضات والدفع الإلكتروني
تُسجَّل التعويضات المقبولة على الطلب. الدفع الإلكتروني غير مفعَّل خلال المرحلة التجريبية ولن يُطلق إلا مع مزود دفع مرخص.`,
`[À VALIDER] Modalités de remboursement COD (espèces/virement) et délais. [À VALIDER] Facturation TVA sur commissions et livraisons (régime fiscal de l'exploitant à définir). [À VALIDER] Conditions d'activation d'un PSP (CMI…) avant tout paiement en ligne.`),

    P("conditions-marchands", "Conditions des marchands", "Merchant Terms", "شروط التجار",
`## 1. Statut du marchand
L'espace marchand est réservé aux professionnels dûment identifiés. Le Marchand garantit l'exactitude de ses informations, la licéité et la conformité de ses produits, et la disponibilité réelle des articles mis en vente (les quantités affichées sont issues de son inventaire).

## 2. Obligations du marchand
Le Marchand s'engage à : décrire fidèlement ses produits (prix, images, caractéristiques, état), honorer les commandes confirmées dans les délais affichés, appliquer sa politique de retour publiée, et répondre aux questions des clients via la plateforme. La vente de contrefaçons est interdite et peut entraîner la suspension du compte et de la boutique.

## 3. Commission et règlement des ventes
Catch prélève une commission sur les ventes livrées, au taux en vigueur affiché dans l'espace marchand (paramétrable par l'administration). Les montants dus au Marchand sont calculés à partir des commandes livrées, déduction faite de la commission et des remboursements acceptés, puis réglés selon le modèle de règlement en vigueur (suivi dans l'espace Finance). Les promotions créées par le Marchand sont financées par le Marchand.

## 4. QR codes et campagnes
Les QR codes boutique et les QR/liens de campagne permettent d'attribuer les visites et commandes à la boutique ou à la campagne concernée. Les statistiques affichées au Marchand proviennent des événements réellement enregistrés.

## 5. Suspension
Catch peut suspendre une boutique ou un membre en cas de manquement grave (fraude, contrefaçon, non-respect répété des commandes), après notification sauf urgence.

## 6. Abonnements (Catch Max)
Des formules d'abonnement peuvent être présentées dans l'espace marchand. Pendant le pilote, aucune formule payante n'est facturée : les éventuels avantages sont accordés à titre d'essai ou de geste commercial, sans prélèvement. Toute facturation future fera l'objet d'une information préalable et d'une mise à jour de ces conditions.`,
`## 1. Merchant status
The merchant area is for duly identified professionals who guarantee the accuracy of their information and the legality and availability of their products.

## 2. Obligations
Merchants must describe products accurately, honour confirmed orders, apply their published return policy and answer customer questions. Counterfeit goods are prohibited.

## 3. Commission & payouts
Catch charges a commission on delivered sales at the rate shown in the merchant area. Amounts due are computed from delivered orders minus commission and accepted refunds. Merchant-funded promotions are financed by the merchant.

## 4. Subscriptions
During the pilot, no paid subscription is billed; any benefits are granted as trials or courtesy, with no charge.`,
`## 1. وضعية التاجر
فضاء التجار مخصص للمهنيين المعرفين قانونياً، الذين يضمنون دقة معلوماتهم وقانونية منتجاتهم وتوفرها الفعلي.

## 2. الالتزامات
يلتزم التجار بوصف المنتجات بدقة، واحترام الطلبات المؤكدة، وتطبيق سياسة الإرجاع المنشورة، والرد على أسئلة الزبناء. تُمنع المنتجات المقلدة.

## 3. العمولة والتسويات
تقتطع Catch عمولة على المبيعات المسلّمة بالنسبة المعروضة في فضاء التاجر. تُحسب المستحقات من الطلبات المسلّمة بعد خصم العمولة والتعويضات المقبولة. العروض التجارية يمولها التاجر نفسه.

## 4. الاشتراكات
خلال المرحلة التجريبية، لا يُفوتر أي اشتراك مدفوع؛ المزايا الممنوحة هي تجريبية أو مجاملة، دون أي اقتطاع.`,
`[À VALIDER] Taux et modèle de commission contractuels, délais de règlement au marchand, retenues TVA. [À VALIDER] Clause de suspension/résiliation et préavis. [À VALIDER] Propriété intellectuelle des contenus marchands (licence d'affichage). [À VALIDER] Conditions futures Catch Max/billing avant activation.`),

    P("reclamations-support", "Réclamations et support", "Complaints & Support", "الشكاوى والدعم",
`## 1. Nous contacter
Pour toute question ou réclamation, utilisez d'abord le suivi de votre commande (messages avec la boutique), ou contactez le support Catch via les coordonnées affichées en bas de page. Indiquez votre numéro de commande pour un traitement plus rapide.

## 2. Traitement des réclamations
Catch transmet votre réclamation au Marchand concerné et peut jouer un rôle de médiation. Les délais de réponse dépendent de la complexité du dossier ; vous recevrez un accusé de prise en charge lorsque la réclamation est ouverte dans notre système de suivi.

## 3. Avis et signalements
Les avis vérifiés proviennent de commandes livrées. Vous pouvez signaler un avis, un produit ou une boutique abusive via les boutons de signalement ; les contenus signalés sont examinés et peuvent être masqués ou retirés.

## 4. Escalade
Si le litige avec un Marchand n'aboutit pas, le support Catch examine le dossier (historique de commande, échanges, preuves fournies) et peut proposer une solution ou appliquer les mesures prévues par nos conditions.`,
`## 1. Contact us
Use your order tracking messages first, or contact Catch support with your order number for faster handling.

## 2. Complaints
Catch forwards your complaint to the merchant and may mediate. Response times depend on the case.

## 3. Reviews & reports
Verified reviews come from delivered orders. You can report abusive content; reported items are reviewed and may be hidden or removed.`,
`## 1. اتصل بنا
استعملوا أولاً رسائل تتبع الطلب، أو اتصلوا بدعم Catch مع رقم طلبكم لمعالجة أسرع.

## 2. الشكاوى
تحيل Catch شكواكم إلى التاجر المعني ويمكنها التوسط. آجال الرد تختلف حسب تعقيد الملف.

## 3. التقييمات والتبليغات
التقييمات الموثقة مصدرها طلبات مسلّمة. يمكنكم التبليغ عن محتوى مسيء؛ تتم مراجعته وقد يُخفى أو يُحذف.`,
`[À VALIDER] Délais d'engagement de réponse et voies de recours externes (médiation de consommation, associations). [À VALIDER] Coordonnées officielles support (email/téléphone réels, pas les valeurs démo).`),

    P("mentions-legales", "Mentions légales", "Legal Notices", "الإشعارات القانونية",
`## 1. Éditeur de la plateforme
La plateforme Catch est exploitée par [RAISON SOCIALE — À COMPLÉTER], immatriculée au Registre du commerce de [VILLE] sous le numéro [RC — À COMPLÉTER], identifiant fiscal [IF — À COMPLÉTER]. Adresse du siège : [ADRESSE COMPLÈTE — À COMPLÉTER]. Contact : [EMAIL/PHONE OFFICIEL — À COMPLÉTER].

## 2. Direction de la publication
Le directeur de la publication est [NOM — À COMPLÉTER].

## 3. Hébergement
La plateforme est hébergée par [HÉBERGEUR — À COMPLÉTER], [coordonnées/adresse de l'hébergeur le cas échéant].

## 4. Propriété intellectuelle
La structure de la plateforme, sa marque et ses contenus propres sont protégés. Les contenus fournis par les Marchands (descriptions, images) restent sous leur responsabilité ; en les publiant, le Marchand accorde à Catch une licence d'affichage pour le fonctionnement du service.

## 5. Données personnelles
Le traitement des données personnelles est décrit dans la Politique de confidentialité.`,
`## 1. Platform operator
Catch is operated by [LEGAL NAME — TO COMPLETE], registered in [CITY] trade register under [RC — TO COMPLETE], tax ID [IF — TO COMPLETE]. Registered office: [FULL ADDRESS — TO COMPLETE]. Contact: [OFFICIAL EMAIL/PHONE — TO COMPLETE].

## 2. Hosting & IP
Hosting provider: [TO COMPLETE]. Platform content is protected; merchant content remains the merchant's responsibility, with a display licence granted to Catch for operating the service.`,
`## 1. مشغل المنصة
تُشغَّل منصة Catch من طرف [الاسم القانوني — يُستكمل]، مسجلة بالسجل التجاري لـ[المدينة] تحت رقم [RC — يُستكمل]، والمعرف الضريبي [IF — يُستكمل]. المقر: [العنوان الكامل — يُستكمل]. الاتصال: [بريد/هاتف رسمي — يُستكمل].

## 2. الاستضافة والملكية الفكرية
مزود الاستضافة: [يُستكمل]. محتوى المنصة محمي؛ محتويات التجار تبقى تحت مسؤوليتهم مع ترخيص عرض لـ Catch لتشغيل الخدمة.`,
`[À COMPLÉTER] Raison sociale, RC, IF, adresse, directeur de publication, hébergeur — requis avant publication publique. [À VALIDER] Forme juridique et régime fiscal de l'exploitant.`),
  ];
  for (const page of pages) page.updatedAt = at;
  return pages;
}
