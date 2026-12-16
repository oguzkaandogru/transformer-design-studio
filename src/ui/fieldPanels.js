/* Hangi girdi alanı hangi bölümde? Hata rozetleri ve "alana git" bağlantıları için.
 * tests/fieldPanels.test.js, arayüzdeki her bind("…") alanının burada doğru
 * bölüme bağlı olduğunu denetler; yeni alan eklenince bu listeye de ekleyin. */
const BY_PANEL = {
  ister: ["S", "f", "U1", "U2", "group", "P0g", "P0Tol", "Pkg", "PkTol", "Zg", "Ztol", "LPAg", "iecTol", "ecoTier", "ecoUmHV", "ecoUmLV", "lvType", "hvType", "coreMat", "cool", "exp"],
  on: ["Bseed", "JsAl", "JsCu", "kIzoDiv", "gesTip"],
  sargi: ["T2", "T1override", "lvHw", "lvMat", "lvFoilT", "lvDia", "lvDiaIns", "lvPar", "lvW", "lvT", "lvWi", "lvTi", "i2", "nd2", "wd2", "lvKenar", "lvRadyal", "kComp", "hvMat", "hvDia", "hvDiaIns", "hvPar", "hvW", "hvT", "hvWi", "hvTi", "i1lay", "nd1", "wd1", "hvKenar", "hvRadyal", "gapCoreLvGenis", "gapCoreLvDar", "leadStartLV", "kalipSilindir", "lvGenisExtra", "leadEndLV", "hvLvKanal", "hvAltIzol", "hvGenisExtra", "ovalYerlesim", "coreLvCylinder", "kalipEkstraRound", "hvLvWrap", "Hw"],
  nuve: ["coreShape", "d", "ovalGenis", "coreSym", "stepWidthsManual", "AnetOverride", "stepLapJoint", "stepLapShift", "takozAlt", "takozUst", "presBarT", "tieRodN", "tieRodD", "LLoverride", "winWoverride", "lamTManual", "ksf", "wSpManual", "VAspManual", "kbf", "kcorn", "Bmax", "autoGeom", "aCoreLV", "gHVLV", "cpp", "cy", "edge", "cts", "ctl", "hE", "hG", "hgas", "gOverride", "nStepsAG", "nStepsYG", "nSteps", "stepLapN", "stepLapSheets"],
  sogutma: ["oilType", "ta", "tminAmb", "dto", "dtw", "tFill", "consD", "consL", "tankPlateT", "paintDevMult", "radPanelArea", "autoEmp", "Ptank", "Pbush", "Plead", "finAuto", "finD", "finPitch", "finT", "finSizeMode", "finFrame", "finCover", "radW", "KV", "vRadPanel", "radKgPanel", "coverHV", "coverLV"],
  kademe: ["tapMode", "tapStep", "tapsPlus", "tapsMinus", "tapListStr", "lvRhoOverride", "hvRhoOverride", "tSC", "sigmaMax", "K1n", "K2n", "K3n", "P1n", "P2n", "dLwLp", "fanCount", "fanLwa0", "pf", "eddyModel"],
  bara: ["baraEnabled", "baraWinding", "baraMat", "baraB", "baraT", "baraIOverride", "baraTheta", "baraJ", "baraK2Mode", "baraL", "baraD", "baraN"],
};

export const FIELD_PANEL = Object.fromEntries(
  Object.entries(BY_PANEL).flatMap(([panel, keys]) => keys.map((k) => [k, panel])),
);

/* Bir hata nesnesindeki ({ alan: mesaj }) alanları bölümlere göre sayar */
export function countByPanel(errors) {
  const out = {};
  for (const k of Object.keys(errors || {})) {
    const p = FIELD_PANEL[k];
    if (p) out[p] = (out[p] || 0) + 1;
  }
  return out;
}
