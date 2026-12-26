// 免許は何歳から？の問題を作る（ブラウザと node の両方で使う）。
// 中身は、e-Gov 法令検索の道路交通法 第84条（免許の種類）・第88条（免許を与えない年齢）・第96条（受験資格）に書いてあることだけ（2026-11-17 に読んだ。下の SRC）。
// 1問は、免許の種類を見て、何歳からもらえるか（試験を受けられるか）を選ぶ。正解したら2段目「ほかの免許も要る？」を選ぶ。
// 仮免許・試験の中身・教習所・費用・病気などの欠格の細目・政令で決める特例の細目は扱わない。
// 乱数 R は呼ぶ回数が毎回同じになるように使う（sort の比較の中では引かない）。同じ tag なら、どの端末でも同じ問題になる。
// KINDS は最後に足すだけにし、足す種類には since:"YYYY-MM-DD"（出し始める日・公開の翌日以降）を付ける。
// 日の抽選はその日にあった種類だけから選ぶので、過去の日と今日の5問は変わらない。言い回し（選び肢・問いの文）は足さない（保存ずみの tag から別の文ができるため）。
(function (root) {
  "use strict";
  const LV = ["やさしい", "ふつう", "むずかしい"];
  const DOKO = "https://laws.e-gov.go.jp/law/335AC0000000105";

  // 出典（画面の「なぜ」に出す）
  const SRC = {
    d88: ["e-Gov 法令検索「道路交通法」第88条", DOKO],
    d96: ["e-Gov 法令検索「道路交通法」第96条", DOKO],
  };

  // 選び肢になる年齢（6。若い順）
  const LEVELS = ["16歳", "17歳6か月", "18歳", "19歳", "20歳", "21歳"];
  // 2段目「ほかの免許も要る？」の3つ（第96条で決まる）
  const GRP_OF = {};
  const GROUPS = {
    nashi: { name: "要らない", sub: "はじめての免許でもよい" },
    motsu: { name: "持っていることが要る", sub: "年数の決まりはない" },
    keiken: { name: "経験の年数も要る", sub: "ほかの免許を何年か持つ" },
  };
  const GRP_WHY = {
    nashi: "原付・二輪・普通・準中型・大型特殊などは、ほかの免許を持っていなくても試験を受けられます（道路交通法 第96条）。",
    motsu: "牽引免許の試験は、大型・中型・準中型・普通・大型特殊などの免許を今持っている人だけが受けられます（道路交通法 第96条第4項）。",
    keiken: "大型・中型・第二種の試験は、ほかの免許を持ち、持っていた期間が通算で決まった年数以上の人だけが受けられます（道路交通法 第96条）。",
  };

  // part:ri:begin（shared-workflows の template/parts/data/ri.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  const ri = (R, a, b) => a + Math.floor(R() * (b - a + 1));
  // part:ri:end
  // part:shuffle:begin（shared-workflows の template/parts/data/shuffle.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function shuffle(R, a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = ri(R, 0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  // part:shuffle:end
  // part:pickN:begin（shared-workflows の template/parts/data/pickN.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function pickN(R, a, n) { return shuffle(R, a).slice(0, n); }
  // part:pickN:end

  // 選び肢：やさしいは3つ（まぎらわしい年齢 near を入れない）、ふつうは4つ、むずかしいは4つ（near を1つ必ず入れる）
  function distract(R, a, lv, near) {
    const all = LEVELS.map((_, i) => i).filter((i) => i !== a);
    if (lv === 0) return pickN(R, all.filter((i) => !near.includes(i)), 2);
    if (lv === 1) return pickN(R, all, 3);
    const nb = all.filter((i) => near.includes(i)), rest = all.filter((i) => !near.includes(i));
    return [...pickN(R, nb, 1), ...pickN(R, rest, 2)];
  }
  function nenreiQ(a, sit, near) {
    return (R, lv) => {
      const si = ri(R, 0, sit.length - 1), ds = distract(R, a, lv, near);
      const q = sit[si] + "　何歳から？";
      return { type: "act", media: sit.media, q, opts: shuffle(R, [a, ...ds]).map((i) => LEVELS[i]), ans: LEVELS[a], rev: false, v: `${si}:${ds.join(".")}` };
    };
  }
  // id：種類、lv：難しさ、ans：答えの年齢、grp：ほかの免許が要るか（nashi・motsu・keiken）、name：帳に出す名前、look：1回目のヒント、key：2回目のヒント（条文の言葉）、why：説明、sit：言い方、near：まぎらわしい範囲、media：問いの見出し
  // 条文の言葉をヒントに出すときに、意味を変えずに読みやすくする（「三月」→「3か月」・「知つた」→「知った」・漢数字→数字）。
  // 条文の「三月」は3か月のこと（3月とまちがえやすい）。shared-workflows の scripts/game-ja.mjs の law:raw が見る（routines/game-ja.md）
  const KN = { "〇": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
  const kanjiNum = (s) => { let n = 0, c = 0; for (const ch of s) { const u = { "十": 10, "百": 100, "千": 1000 }[ch]; if (u) { n += (c || 1) * u; c = 0; } else c = KN[ch]; } return n + c; };
  const lawPlain = (s) => String(s)
    .replace(/([〇一二三四五六七八九十百千]+)(?:箇月|月(?![〇一二三四五六七八九十0-9]*日))/g, (_, k) => kanjiNum(k) + "か月")
    .replace(/([〇一二三四五六七八九十百千]+)(年|日|か月|週間|時間|歳|分の|条|項|号|メートル|キロメートル|キログラム|トン|人|回)/g, (_, k, u) => kanjiNum(k) + u)
    .replace(/(分の|条の)([〇一二三四五六七八九十百千]+)/g, (_, p, k) => p + kanjiNum(k))
    .replace(/([一-龯]|[あよなわ])つ(た(?!め)|て)/g, "$1っ$2");
  const K = (id, lv, ans, grp, name, look, key, why, sit, near = [], media = "免許") => {
    const a = LEVELS.indexOf(ans), nr = near.map((n) => LEVELS.indexOf(n));
    if (a < 0 || nr.some((i) => i < 0)) throw new Error("年齢の名前がちがう: " + id);
    if (!GROUPS[grp]) throw new Error("2段目がちがう: " + id);
    if (!/第(88|96)条/.test(why)) throw new Error("説明に条が無い: " + id);
    sit.media = media;
    return { id, lv, a, ans, grp, near: nr, name, look, key: lawPlain(key), why, src: ["d88", "d96"].filter((x) => why.includes(x === "d88" ? "第88条" : "第96条")), make: nenreiQ(a, sit, nr) };
  };

  const KINDS = [
    // ---- やさしい（よく知られた免許） ----
    K("gentsuki", 0, "16歳", "nashi", "原付免許", "高校生のころの年齢です。", "普通二輪免許、小型特殊免許及び原付免許にあつては十六歳に…満たない者",
      "原付免許は、16歳からもらえます（道路交通法 第88条）。",
      ["原付免許（原動機付自転車免許）をもらえる年齢。", "原付バイクの免許をもらえる年齢。", "原付免許の試験に受かって、免許をもらえる年齢。", "原付免許を受けられる年齢。", "原動機付自転車免許をもらえるのは。"], ["18歳"]),
    K("futsu", 0, "18歳", "nashi", "普通免許", "おとな（成年）と同じ年齢です。", "準中型免許、普通免許、大型特殊免許、大型二輪免許及び牽引免許にあつては十八歳…",
      "普通免許は、18歳からもらえます（道路交通法 第88条）。",
      ["普通免許（ふつうの乗用車の免許）をもらえる年齢。", "普通自動車免許をもらえる年齢。", "自家用の乗用車を運転する普通免許をもらえる年齢。", "普通免許を受けられる年齢。", "普通自動車免許の免許証をもらえるのは。"], ["17歳6か月"]),
    K("futsu-nirin", 0, "16歳", "nashi", "普通二輪免許", "原付と同じ年齢です。", "普通二輪免許、小型特殊免許及び原付免許にあつては十六歳…",
      "普通二輪免許は、16歳からもらえます（道路交通法 第88条）。",
      ["普通二輪免許（中くらいのオートバイの免許）をもらえる年齢。", "普通自動二輪車免許をもらえる年齢。", "排気量400ccまでのオートバイを運転する普通二輪免許の年齢。", "普通二輪免許を受けられる年齢。", "普通自動二輪車免許の免許証をもらえるのは。"], ["18歳"]),
    K("kotoku", 0, "16歳", "nashi", "小型特殊免許", "原付と同じ年齢です。", "普通二輪免許、小型特殊免許及び原付免許にあつては十六歳…",
      "小型特殊免許は、16歳からもらえます（道路交通法 第88条）。",
      ["小型特殊免許（小さな農耕用の車などの免許）をもらえる年齢。", "小型特殊自動車免許をもらえる年齢。", "小さなトラクターなどを運転する小型特殊免許の年齢。", "小型特殊免許を受けられる年齢。", "小型特殊自動車免許の免許証をもらえるのは。"], ["18歳"]),
    K("ogata", 0, "21歳", "keiken", "大型免許", "いちばん上の年齢です。", "大型免許にあつては二十一歳…",
      "大型免許は、21歳からです。ほかの免許を通算3年以上持っていることも要ります（道路交通法 第88条・第96条）。",
      ["大型免許（大きなトラックやバスの免許）をもらえる年齢。", "大型自動車免許をもらえる年齢。", "大きなトラックを運転する大型免許の年齢（ふつうの場合）。", "大型免許を受けられる年齢（ふつうの場合）。", "大型自動車免許の免許証をもらえるのは（ふつうの場合）。"], ["20歳"]),
    K("chugata", 0, "20歳", "keiken", "中型免許", "大型より1つ下の年齢です。", "中型免許にあつては二十歳…",
      "中型免許は、20歳からです。ほかの免許を通算2年以上持っていることも要ります（道路交通法 第88条・第96条）。",
      ["中型免許（中くらいのトラックの免許）をもらえる年齢。", "中型自動車免許をもらえる年齢。", "中くらいのトラックを運転する中型免許の年齢（ふつうの場合）。", "中型免許を受けられる年齢（ふつうの場合）。", "中型自動車免許の免許証をもらえるのは（ふつうの場合）。"], ["21歳"]),
    // ---- ふつう ----
    K("junchu", 1, "18歳", "nashi", "準中型免許", "普通免許と同じ年齢です。", "準中型免許、普通免許、大型特殊免許…にあつては十八歳…",
      "準中型免許は、18歳からもらえます。ほかの免許は要りません（道路交通法 第88条）。",
      ["準中型免許（小さめのトラックの免許）をもらえる年齢。", "準中型自動車免許をもらえる年齢。", "宅配などの小さめのトラックを運転する準中型免許の年齢。", "準中型免許を受けられる年齢。", "準中型自動車免許の免許証をもらえるのは。"], ["20歳"]),
    K("ogata-toku", 1, "18歳", "nashi", "大型特殊免許", "名前に「大型」がついても、普通免許と同じ年齢です。", "…大型特殊免許、大型二輪免許及び牽引免許にあつては十八歳…",
      "大型特殊免許は、18歳からもらえます（道路交通法 第88条）。",
      ["大型特殊免許（ショベルカーなどの免許）をもらえる年齢。", "大型特殊自動車免許をもらえる年齢。", "ロードローラーなどを道路で運転する大型特殊免許の年齢。", "大型特殊免許を受けられる年齢。", "大型特殊自動車免許の免許証をもらえるのは。"], ["21歳"]),
    K("ogata-nirin", 1, "18歳", "nashi", "大型二輪免許", "普通二輪より上の年齢です。", "…大型二輪免許及び牽引免許にあつては十八歳…",
      "大型二輪免許は、18歳からもらえます。普通二輪免許の16歳より上です（道路交通法 第88条）。",
      ["大型二輪免許（大きなオートバイの免許）をもらえる年齢。", "大型自動二輪車免許をもらえる年齢。", "排気量の大きなオートバイを運転する大型二輪免許の年齢。", "大型二輪免許を受けられる年齢。", "大型自動二輪車免許の免許証をもらえるのは。"], ["16歳"]),
    K("kenin", 1, "18歳", "motsu", "牽引免許", "普通免許と同じ年齢です。", "…大型二輪免許及び牽引免許にあつては十八歳…",
      "牽引免許は、18歳からです。大型・普通などの免許を今持っていることも要ります（道路交通法 第88条・第96条第4項）。",
      ["牽引免許（重い車を引っぱる車の免許）をもらえる年齢。", "牽引免許をもらえる年齢。", "トレーラーを引っぱる牽引免許の年齢。", "牽引免許を受けられる年齢。", "牽引免許の免許証をもらえるのは。"], ["21歳"]),
    K("futsu-shiken", 1, "17歳6か月", "nashi", "普通免許の試験", "免許をもらえる年齢より半年早いです。", "準中型免許及び普通免許の運転免許試験にあつては、十七歳六か月以上の者…も受けることができる。",
      "普通免許の試験は、17歳6か月から受けられます。免許をもらえるのは18歳からです（道路交通法 第96条）。",
      ["普通免許の運転免許試験を受けられる年齢。", "普通自動車免許の試験を受けられる年齢。", "普通免許の試験だけ先に受けられる年齢。", "普通免許の試験を受けられるのは。", "普通自動車免許の運転免許試験を受けられるのは。"], ["18歳"], "試験"),
    K("nishu", 1, "21歳", "keiken", "第二種免許", "大型免許と同じ年齢です。", "二十一歳…以上の者で、…通算して三年…以上のもの",
      "タクシーなどでお客を運ぶ第二種免許は、21歳からです。ほかの免許を通算3年以上持っていることも要ります（道路交通法 第96条第5項）。",
      ["普通第二種免許（タクシーでお客を運ぶ免許）を受けられる年齢（ふつうの場合）。", "普通自動車第二種免許を受けられる年齢（ふつうの場合）。", "お客を乗せて運ぶ第二種免許の年齢（ふつうの場合）。", "第二種免許の試験を受けられる年齢（ふつうの場合）。", "大型第二種免許の試験を受けられるのは（ふつうの場合）。"], ["20歳"], "試験"),
    // ---- むずかしい（試験の年齢・特例） ----
    K("junchu-shiken", 2, "17歳6か月", "nashi", "準中型免許の試験", "普通免許の試験と同じ決まりです。", "準中型免許及び普通免許の運転免許試験にあつては、十七歳六か月以上の者…も受けることができる。",
      "準中型免許の試験も、17歳6か月から受けられます。免許をもらえるのは18歳からです（道路交通法 第96条）。",
      ["準中型免許の運転免許試験を受けられる年齢。", "準中型自動車免許の試験を受けられる年齢。", "準中型免許の試験だけ先に受けられる年齢。", "準中型免許の試験を受けられるのは。", "準中型自動車免許の運転免許試験を受けられるのは。"], ["18歳"], "試験"),
    K("ogata-tokurei", 2, "19歳", "keiken", "大型免許（特例の教習）", "特例の教習を終えた人は、早くなります。", "大型免許にあつては二十一歳（政令で定める者にあつては、十九歳）…",
      "政令で決める特例の教習を終えた人は、大型免許を19歳からもらえます。ふつうは21歳です（道路交通法 第88条・第96条）。",
      ["政令で決める特例の教習を終えた人が、大型免許をもらえる年齢。", "特例の教習を修了した人の、大型自動車免許の年齢。", "特例教習を終えた人が大型免許を受けられる年齢。", "大型免許の特例（政令で定める者）の年齢。", "特例の教習を終えた人が、大型自動車免許をもらえるのは。"], ["21歳"]),
    K("chugata-tokurei", 2, "19歳", "keiken", "中型免許（特例の教習）", "大型の特例と同じ年齢です。", "中型免許にあつては二十歳（政令で定める者にあつては、十九歳）…",
      "政令で決める特例の教習を終えた人は、中型免許を19歳からもらえます。ふつうは20歳です（道路交通法 第88条・第96条）。",
      ["政令で決める特例の教習を終えた人が、中型免許をもらえる年齢。", "特例の教習を修了した人の、中型自動車免許の年齢。", "特例教習を終えた人が中型免許を受けられる年齢。", "中型免許の特例（政令で定める者）の年齢。", "特例の教習を終えた人が、中型自動車免許をもらえるのは。"], ["20歳"]),
    K("nishu-tokurei", 2, "19歳", "keiken", "第二種免許（特例の教習）", "大型の特例と同じ年齢です。", "二十一歳（政令で定める教習を修了した者…にあつては、十九歳）以上の者…",
      "政令で決める教習を終えた人は、第二種免許の試験を19歳から受けられます。ふつうは21歳です（道路交通法 第96条第5項）。",
      ["政令で決める教習を終えた人が、普通第二種免許の試験を受けられる年齢。", "特例の教習を修了した人の、第二種免許の試験の年齢。", "特例教習を終えた人が第二種免許を受けられる年齢。", "第二種免許の特例（政令で定める教習）の年齢。", "特例の教習を終えた人が、第二種免許の試験を受けられるのは。"], ["21歳"], "試験"),
    K("kenin-nishu", 2, "21歳", "keiken", "牽引第二種免許", "ほかの第二種免許と同じ年齢です。", "牽引第二種免許の運転免許試験については、二十一歳…以上の者で…",
      "牽引第二種免許の試験は、21歳からです。牽引免許なども持ち、通算3年以上の経験が要ります（道路交通法 第96条第5項）。",
      ["牽引第二種免許（お客を乗せた車を引っぱる免許）を受けられる年齢（ふつうの場合）。", "牽引第二種免許の試験を受けられる年齢（ふつうの場合）。", "お客を乗せる車を牽引する第二種免許の年齢（ふつうの場合）。", "牽引第二種免許を受けられる年齢（ふつうの場合）。", "牽引第二種免許の運転免許試験を受けられるのは（ふつうの場合）。"], ["18歳"], "試験"),
    // ---- 2026-12-28 から出す上級の種類（上級が前の日と同じ種類になるのを防ぐ。条文の表は変えず、第二種免許の種類・特例を別の種類にした） ----
    { ...K("chugata-nishu", 2, "21歳", "keiken", "中型第二種免許", "中型免許より1つ上の年齢です。", "牽引第二種免許以外の第二種免許の運転免許試験については、二十一歳…以上の者で…",
      "中型第二種免許の試験は、21歳からです。中型免許の20歳より1つ上で、ほかの免許を通算3年以上持っていることも要ります（道路交通法 第96条第5項）。",
      ["中型第二種免許（中型のバスなどでお客を運ぶ免許）を受けられる年齢（ふつうの場合）。", "中型第二種免許の試験を受けられる年齢（ふつうの場合）。", "お客を乗せる中型車を運転する第二種免許の年齢（ふつうの場合）。", "中型第二種免許を受けられる年齢（ふつうの場合）。", "中型第二種免許の運転免許試験を受けられるのは（ふつうの場合）。"], ["20歳"], "試験"), since: "2026-12-28" },
    { ...K("kenin-nishu-tokurei", 2, "19歳", "keiken", "牽引第二種免許（特例の教習）", "ほかの第二種免許の特例と同じ年齢です。", "牽引第二種免許の運転免許試験については、二十一歳（政令で定める教習を修了した者…にあつては、十九歳）以上の者で…",
      "政令で決める教習を終えた人は、牽引第二種免許の試験を19歳から受けられます。ふつうは21歳です（道路交通法 第96条第5項）。",
      ["政令で決める教習を終えた人が、牽引第二種免許の試験を受けられる年齢。", "特例の教習を修了した人の、牽引第二種免許の試験の年齢。", "特例教習を終えた人が牽引第二種免許を受けられる年齢。", "牽引第二種免許の特例（政令で定める教習）の年齢。", "特例の教習を終えた人が、牽引第二種免許の試験を受けられるのは。"], ["21歳"], "試験"), since: "2026-12-28" },
  ];
  const BY = Object.fromEntries(KINDS.map((k) => [k.id, k]));
  const kindsOf = (lv, date) => KINDS.filter((k) => k.lv === lv && (!date || !k.since || k.since <= date)).map((k) => k.id);

  // part:seedOf:begin（shared-workflows の template/parts/data/seedOf.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function seedOf(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  // part:seedOf:end
  // part:rng:begin（shared-workflows の template/parts/data/rng.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // part:rng:end

  // 1問を作る。tag は「種類|種」（例 "futsu|2026-11-18:d0"）。同じ tag ならいつも同じ問題
  function make(tag) {
    const [kind] = String(tag).split("|"), k = Object.prototype.hasOwnProperty.call(BY, kind) ? BY[kind] : null;
    if (!k) return null;
    const p = k.make(rng(seedOf(tag)), k.lv);
    return { tag, kind, lv: k.lv, name: k.name, look: k.look, key: k.key, why: k.why, grp: k.grp, gwhy: GRP_WHY[k.grp], src: k.src.map((s) => SRC[s]), ...p };
  }
  // 同じ問題かを見分ける鍵（種類・言い方・選び肢の組）
  const keyOf = (P) => `${P.kind}:${P.q}:${P.opts.slice().sort().join("/")}`;

  // part:hardPick:begin（shared-workflows の template/parts/data/hardPick.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function hardPick(date, pool, extra, n) { const ord = (a) => a.slice().sort((x, y) => seedOf("hard-order:" + x) - seedOf("hard-order:" + y)), p = ord(pool), e = ord(extra || []); while (p.length < 2 * n && e.length) p.push(e.shift()); const s = (Math.floor(Date.parse(date) / 864e5) * n) % p.length; return Array.from({ length: Math.min(n, p.length) }, (_, i) => p[(s + i) % p.length]); }
  // part:hardPick:end
  // 2026-12-28 から上級の種類は前の日と重ならないよう回して選ぶ（上級が5種類だと前の日と必ず重なり49%）。上級の種類を5→7に足したので、7種類を3つずつ回す。
  // 今日のむずかしい1問は、その日の上級の3種類のほかから選ぶ。2026-12-28 より前の日は変えない
  const HARD_ROT_FROM = "2026-12-28";
  const hardWin = (date) => hardPick(date, kindsOf(2, date), kindsOf(1, date), 3);
  // 今日の5問（やさしい2・ふつう2・むずかしい1）。種類は重ねない
  function dailyTags(date) {
    const R = rng(seedOf("day:" + date)), e = pickN(R, kindsOf(0, date), 2), n = pickN(R, kindsOf(1, date), 2), h = pickN(R, date >= HARD_ROT_FROM ? kindsOf(2, date).filter((x) => !hardWin(date).includes(x)) : kindsOf(2, date), 1);
    return [...e, ...n, ...h].map((id, i) => `${id}|${date}:d${i}`);
  }
  // 上級の3問（むずかしいだけ・今日の5問のむずかしいとは別の種類）。2026-12-23 から、前の日の上級の種類を出さず、前の2日の種類も後回しにする（種類が足りないときは前の日の種類を最小限だけ使う）。それより前の日は作ったときのまま
  const HARD_FROM = "2026-12-23";
  const dayBefore = (d) => new Date(Date.parse(d + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
  const hardMemo = new Map();
  function hardOld(date) {
    const dh = dailyTags(date)[4].split("|")[0], R = rng(seedOf("hard:" + date)), h = pickN(R, kindsOf(2, date).filter((x) => x !== dh), 3);
    return h.map((id, i) => `${id}|${date}:h${i}`);
  }
  function hardTags(date) {
    if (date >= HARD_ROT_FROM) return hardWin(date).map((id, i) => `${id}|${date}:h${i}`);
    if (date < HARD_FROM) return hardOld(date);
    const tagsOf = (d) => (d < HARD_FROM ? hardOld(d) : hardMemo.get(d));
    const chain = [];
    for (let d = date; d >= HARD_FROM && !hardMemo.has(d); d = dayBefore(d)) chain.push(d);
    for (const d of chain.reverse()) {
      const dh = dailyTags(d)[4].split("|")[0], R = rng(seedOf("hard:" + d));
      const p1 = new Set(tagsOf(dayBefore(d)).map((t) => t.split("|")[0])), p2 = new Set(tagsOf(dayBefore(dayBefore(d))).map((t) => t.split("|")[0]));
      const cand = kindsOf(2, d).filter((x) => x !== dh);
      const tiers = [cand.filter((x) => !p1.has(x) && !p2.has(x)), cand.filter((x) => !p1.has(x) && p2.has(x)), cand.filter((x) => p1.has(x))];
      const h = [];
      for (const t of tiers) h.push(...pickN(R, t, 3 - h.length));
      hardMemo.set(d, h.map((id, i) => `${id}|${d}:h${i}`));
    }
    return hardMemo.get(date).slice();
  }

  const MKN = { KINDS, BY, GROUPS, GRP_OF, GRP_WHY, LV, SRC, LEVELS, ORGS: LEVELS, kindsOf, seedOf, rng, make, keyOf, dailyTags, hardTags, pickN };
  if (typeof module !== "undefined" && module.exports) module.exports = MKN; else root.MKN = MKN;
})(typeof self !== "undefined" ? self : this);
