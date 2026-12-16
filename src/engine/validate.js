/* Girdi doğrulaması — hesaptan ÖNCE çalışır.
 * Dönen nesne { alanAnahtarı: "Türkçe hata mesajı" } biçimindedir; boşsa
 * girdiler hesaplanabilir. Kurallar yalnızca fiziksel olarak tanımsız veya
 * hesabı çökerten değerleri yakalar (boş, sıfır, negatif, izoleli < çıplak);
 * mühendislik sınırları (garantiler, sıcaklıklar) motorun ihlal listesindedir. */

const num = (v) => (v === "" || v == null ? NaN : Number(v));

export function validateInputs(inp) {
  const e = {};
  const req = (k, label, { min = 0, strict = true, integer = false } = {}) => {
    const v = num(inp[k]);
    if (!Number.isFinite(v)) e[k] = `${label} girilmeli`;
    else if (strict ? v <= min : v < min) e[k] = `${label} ${strict ? ">" : "≥"} ${min} olmalı`;
    else if (integer && !Number.isInteger(v)) e[k] = `${label} tam sayı olmalı`;
  };
  const ge = (kBig, kSmall, msg) => {
    if (!e[kBig] && !e[kSmall] && num(inp[kBig]) < num(inp[kSmall])) e[kBig] = msg;
  };
  const frac = (k, label) => {
    const v = num(inp[k]);
    if (!Number.isFinite(v) || v < 0 || v > 1) e[k] = `${label} 0 ile 1 arasında bir oran olmalı (ör. 0.15)`;
  };

  // Anma değerleri ve garantiler
  req("S", "Güç");
  req("f", "Frekans");
  req("U1", "YG gerilimi");
  req("U2", "AG gerilimi");
  req("P0g", "P0 garantisi");
  req("Pkg", "Pk garantisi");
  req("Zg", "Uk garantisi");
  frac("P0Tol", "P0 toleransı");
  frac("PkTol", "Pk toleransı");
  frac("Ztol", "Uk toleransı");

  // Nüve ve sargı ana ölçüleri
  req("d", "Nüve çapı");
  req("T2", "AG sarım sayısı", { integer: true });
  req("lvHw", "İnşa boyu");
  req("Bmax", "B üst sınırı");
  if (inp.coreShape === "oval") {
    req("ovalGenis", "Oval geniş ölçü");
    if (!e.ovalGenis && !e.d && num(inp.ovalGenis) < num(inp.d)) e.ovalGenis = "Oval geniş ölçü nüve çapından küçük olamaz";
  }

  // AG iletkeni
  req("lvPar", "AG paralel iletken sayısı", { min: 1, strict: false, integer: true });
  if (inp.lvType === "rect") {
    req("lvW", "AG iletken eni"); req("lvT", "AG iletken kalınlığı");
    req("lvWi", "AG izoleli en"); req("lvTi", "AG izoleli kalınlık");
    ge("lvWi", "lvW", "AG izoleli en, çıplak enden küçük olamaz");
    ge("lvTi", "lvT", "AG izoleli kalınlık, çıplak kalınlıktan küçük olamaz");
  } else if (inp.lvType === "foil") {
    req("lvFoilT", "AG folyo kalınlığı");
  } else if (inp.lvType === "round") {
    req("lvDia", "AG tel çapı"); req("lvDiaIns", "AG izoleli tel çapı");
    ge("lvDiaIns", "lvDia", "AG izoleli çap, çıplak çaptan küçük olamaz");
  }

  // YG iletkeni
  req("hvPar", "YG paralel iletken sayısı", { min: 1, strict: false, integer: true });
  if (inp.hvType === "rect") {
    req("hvW", "YG iletken eni"); req("hvT", "YG iletken kalınlığı");
    req("hvWi", "YG izoleli en"); req("hvTi", "YG izoleli kalınlık");
    ge("hvWi", "hvW", "YG izoleli en, çıplak enden küçük olamaz");
    ge("hvTi", "hvT", "YG izoleli kalınlık, çıplak kalınlıktan küçük olamaz");
  } else if (inp.hvType === "round") {
    req("hvDia", "YG tel çapı"); req("hvDiaIns", "YG izoleli tel çapı");
    ge("hvDiaIns", "hvDia", "YG izoleli çap, çıplak çaptan küçük olamaz");
  }

  // Kat yalıtımları ve kanallar (sıfır olabilir, negatif olamaz)
  for (const [k, l] of [["i2", "AG kat yalıtımı"], ["i1lay", "YG kat yalıtımı"], ["nd1", "YG kanal sayısı"], ["nd2", "AG kanal sayısı"]])
    req(k, l, { min: 0, strict: false });

  // Isıl ve kısa devre
  req("dto", "Yağ ısınması", { min: 5 });
  req("dtw", "Sargı ısınması", { min: 5 });
  req("tSC", "Kısa devre süresi");
  if (inp.cool === "fin") {
    req("finPitch", "Kanat hatvesi", { min: 10, strict: false });
    req("finT", "Kanat sac kalınlığı");
    if (!inp.finAuto) req("finD", "Kanat derinliği");
  } else if (inp.cool === "rad") {
    req("radW", "Radyatör dilim kapasitesi");
    req("KV", "Radyatör düzeltme katsayısı");
  }
  if (inp.exp === "gaz") req("tFill", "Dolum sıcaklığı", { min: -50, strict: false });

  // Bara
  if (inp.baraEnabled) {
    req("baraB", "Bara eni"); req("baraT", "Bara kalınlığı");
    req("baraN", "Paralel bara sayısı", { min: 1, strict: false, integer: true });
    req("baraL", "Bara mesnet aralığı"); req("baraD", "Baralar arası mesafe");
  }
  return e;
}

/* Ön tasarım önerisi için gereken asgari isterler. */
export function validatePreDesign(inp) {
  const e = {};
  for (const [k, l] of [["S", "Güç"], ["f", "Frekans"], ["U1", "YG gerilimi"], ["U2", "AG gerilimi"]])
    if (!(num(inp[k]) > 0)) e[k] = `${l} girilmeli`;
  return e;
}
