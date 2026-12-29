#!/usr/bin/env node
/**
 * Arabic copy for the staging catalogue (idempotent).
 *
 * The storefront is Arabic-first, so every product carries `nameAr`,
 * `shortDescriptionAr` and `descriptionAr`. The French fields stay untouched:
 * the FR/EN switcher still has to read them, and nothing is machine-translated at
 * runtime. Missing entries simply keep the French text.
 */
import fs from "node:fs";
import path from "node:path";

const DB = path.join(process.cwd(), "data-staging", "db.json");

const NAMES = JSON.parse(fs.readFileSync(new URL("./ar-names.json", import.meta.url), "utf8"));

/** "<nom> — <clause>" tails used by shortDescription. */
const CLAUSES = {
  "Compatible réseaux marocains, chargeur inclus.": "متوافق مع الشبكات المغربية، والشاحن مرفق.",
  "Coupe actuelle, matière agréable au quotidien.": "قَصّة عصرية وقماش مريح لكل يوم.",
  "Céramique émaillée, passe au lave-vaisselle.": "خزف مزجّج، مناسب لغسالة الأطباق.",
  "Façonné à la main par des artisans de Tanger.": "مصنوع يدويًا على أيدي صنّاع طنجة.",
  "Finition artisanale, s'intègre à tous les styles.": "لمسة حرفية تنسجم مع كل الأنماط.",
  "Formule douce, testée sur peau sensible.": "تركيبة لطيفة، مُختبرة على البشرة الحساسة.",
  "Matériel testé en boutique, facture remise à la livraison.": "مُختبَر في المتجر، والفاتورة تُسلَّم عند التوصيل.",
  "Pensé pour durer dans un intérieur tangérois.": "مصمّم ليدوم في بيت طنجاوي.",
  "Produit du terroir, conditionné à la commande.": "منتوج محلي يُعبَّأ عند الطلب.",
  "Semelle confortable, pointures 39 à 45.": "نعل مريح، والمقاسات من 39 إلى 45.",
  "Sillage longue tenue, flacon pratique.": "أثر يدوم طويلًا في قنينة عملية.",
  "Son équilibré, contrôlé un par un avant l'envoi.": "صوت متوازن، يُفحص واحدًا واحدًا قبل الإرسال.",
  "Tissu respirant, entretien simple.": "قماش يتنفس وسهل العناية.",
  "Épices fraîches, moulues artisanalement.": "توابل طازجة مطحونة بطريقة تقليدية.",
};

/** Middle sentences of the long description. */
const DESC = {
  "Chaque exemplaire est déballé et contrôlé avant expédition : appairage, autonomie et qualité du son vérifiés.": "كل قطعة تُفتح وتُفحص قبل الإرسال: الاقتران، مدة البطارية وجودة الصوت.",
  "Compatible avec les réseaux marocains et testé en boutique.": "متوافق مع الشبكات المغربية ومُختبَر في المتجر.",
  "Céramique émaillée cuite à haute température, utilisable au lave-vaisselle.": "خزف مزجّج مطبوخ في حرارة عالية، صالح لغسالة الأطباق.",
  "Finition travaillée à la main, avec de légères variations qui rendent chaque pièce unique.": "لمسة يدوية دقيقة، باختلافات بسيطة تجعل كل قطعة فريدة.",
  "Formule douce sans parfum agressif, testée sur peau sensible.": "تركيبة لطيفة بلا عطر قوي، مُختبرة على البشرة الحساسة.",
  "Pièce façonnée à la main dans la médina : les mesures et motifs peuvent varier légèrement d'un exemplaire à l'autre, c'est ce qui la rend unique.": "قطعة مشكّلة يدويًا في المدينة العتيقة: قد تختلف المقاسات والزخارف قليلًا من قطعة إلى أخرى، وهذا ما يجعلها فريدة.",
  "Produit du terroir marocain, conditionné à la commande et fermé par la coopérative.": "منتوج محلي مغربي يُعبَّأ عند الطلب ويُغلق من طرف التعاونية.",
  "Semelle amortie et tige souple pour marcher longtemps.": "نعل ممتص للصدمات وجزء علوي مرن للمشي لمسافة طويلة.",
  "Sélectionné et testé par la boutique avant chaque envoi.": "تختاره المتجر وتُجرّبه قبل كل إرسال.",
  "Tissu respirant, coupe droite et entretien facile : lavage en machine à 30°.": "قماش يتنفس، قَصّة مستقيمة وعناية سهلة: غسل في الآلة على 30°.",
  "Un sillage qui tient la journée, dans un flacon pratique à transporter.": "أثر يدوم طوال اليوم، في قنينة سهلة الحمل.",
  "Une pièce choisie pour sa solidité avant son effet : montage simple, matériaux faciles à entretenir et proportions adaptées aux appartements de Tanger.": "قطعة اختيرت لمتانتها قبل شكلها: تركيب بسيط، مواد سهلة العناية ومقاسات مناسبة لشقق طنجة.",
  "Une pièce facile à porter tous les jours, avec des finitions propres et une matière qui vieillit bien.": "قطعة سهلة لكل يوم، بتفاصيل نظيفة وقماش يحسن مظهره مع الوقت.",
  "Épices séchées puis moulues en petites quantités pour garder les arômes.": "توابل تُجفَّف ثم تُطحن بكميات صغيرة للحفاظ على النكهة.",
  "Chargeur et câble fournis, protection d'écran offerte.": "الشاحن والكابل مرفقان، وواقي الشاشة مجانًا.",
  "Composition et contenance détaillées dans les caractéristiques.": "المكوّنات والسعة مفصّلة في المواصفات.",
  "Conservation à l'abri de la lumière conseillée.": "يُنصح بالحفظ بعيدًا عن الضوء.",
  "Conserver dans un bocal hermétique, à l'abri de la lumière.": "يُحفظ في مرطبان محكم بعيدًا عن الضوء.",
  "Facture remise à la livraison, garantie boutique incluse, et service après-vente assuré à Tanger.": "الفاتورة تُسلَّم عند التوصيل، مع ضمان المتجر وخدمة ما بعد البيع في طنجة.",
  "Les pointures disponibles sont dans les options ; échange de taille possible sous 10 jours.": "المقاسات المتوفرة في الخيارات، وإمكانية تبديل المقاس داخل 10 أيام.",
  "Les tailles et coloris sont donnés dans les options.": "المقاسات والألوان مذكورة في الخيارات.",
  "Livré avec son câble de charge.": "يُسلَّم مع كابل الشحن.",
  "Résiste aux chocs du quotidien.": "يقاوم صدمات الاستعمال اليومي.",
  "S'intègre aussi bien à un intérieur moderne que traditionnel.": "ينسجم مع البيت العصري والتقليدي على حد سواء.",
  "Tailles et coloris visibles dans les options.": "المقاسات والألوان ظاهرة في الخيارات.",
  "À conserver au sec et à l'abri de la chaleur.": "يُحفظ في مكان جاف بعيدًا عن الحرارة.",
};

const CLOSING_FR = "Livraison à Tanger en 24–48 h, paiement à la livraison possible partout au Maroc.";
const AR_CLOSING = "التوصيل داخل طنجة خلال 24–48 ساعة، والدفع عند الاستلام متاح في كل المغرب.";

const db = JSON.parse(fs.readFileSync(DB, "utf8"));
const catAr = (id) => {
  const c = db.categories.find((x) => x.id === id);
  return c?.name?.ar || c?.name?.fr || "";
};
let names = 0, shorts = 0, longs = 0, missing = [];

for (const p of db.products) {
  const ar = NAMES[p.name];
  if (!ar) { missing.push(p.name); continue; }
  p.nameAr = ar; names++;

  const sd = p.shortDescription || "";
  const tail = sd.includes(" — ") ? sd.split(" — ").slice(1).join(" — ") : "";
  if (tail && CLAUSES[tail]) { p.shortDescriptionAr = `${ar} — ${CLAUSES[tail]}`; shorts++; }
  else p.shortDescriptionAr = ar;

  const desc = (p.description || "").replace(CLOSING_FR, "").trim();
  const head = `${ar} (${catAr(p.categoryId)})`;
  const rest = desc.replace(/^[^(]*\([^)]*\)\s*proposé[^.]*\.\s*/, "");
  const parts = rest.split(". ").map((s) => s.trim()).filter(Boolean)
    .map((s) => DESC[s.replace(/\.$/, "") + "."] || DESC[s] || "")
    .filter(Boolean);
  p.descriptionAr = [head, ...parts, AR_CLOSING].join(". ").replace(/\.\./g, ".");
  longs++;
}

fs.writeFileSync(DB, JSON.stringify(db, null, 2) + "\n");
console.log(JSON.stringify({ names, shorts, longs, missing: missing.length, missingSample: missing.slice(0, 5) }));
