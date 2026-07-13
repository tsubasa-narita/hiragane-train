/** Fixed speech shipped with the app. Paths are relative to the application root. */

const kanaFiles = {
  'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
  'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
  'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
  'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
  'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
  'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
  'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
  'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
  'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
  'わ': 'wa', 'を': 'wo', 'ん': 'n',
  'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
  'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
  'だ': 'da', 'ぢ': 'dji', 'づ': 'dzu', 'で': 'de', 'ど': 'do',
  'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
  'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
};

const promptDefinitions = {
  choose: ['choose', 'おとを きいて、もじを えらんでね。'],
  chooseAgain: ['choose-again', 'もういちど、きいてみよう。'],
  correct: ['correct', 'できたね。'],
  great: ['great', 'すごい、ばっちり。'],
  almost: ['almost', 'おしい。もうすこしだよ。'],
  departure: ['departure', 'しゅっぱつ しんこう。'],
  arrival: ['arrival', 'えきに とうちゃく。'],
  trace: ['trace', 'ゆびで、せんろを なぞってね。'],
  wordInitial: ['word-initial', 'えの ことばは、なにの もじから はじまるかな。'],
  ticket: ['ticket', 'おなじ もじの きっぷを みつけてね。'],
  carriage: ['carriage', 'もじの じゅんばんに、かしゃを つなげよう。'],
  platform: ['platform', 'おとと おなじ もじの でんしゃは どれかな。'],
};

export const AUDIO_MANIFEST_VERSION = 1;

export const AUDIO_MANIFEST = Object.freeze({
  generatedWith: 'Microsoft Haruka Desktop - Japanese (SAPI)',
  locale: 'ja-JP',
  kana: Object.freeze(Object.fromEntries(Object.entries(kanaFiles).map(([text, file]) => [text, Object.freeze({
    src: `assets/audio/kana/${file}.wav`,
    text,
    locale: 'ja-JP',
  })]))),
  prompts: Object.freeze(Object.fromEntries(Object.entries(promptDefinitions).map(([key, [file, text]]) => [key, Object.freeze({
    src: `assets/audio/prompts/${file}.wav`,
    text,
    locale: 'ja-JP',
  })]))),
});

export function getKanaAudio(kana) {
  return AUDIO_MANIFEST.kana[kana] ?? null;
}
export function getPromptAudio(key) {
  return AUDIO_MANIFEST.prompts[key] ?? null;
}

export function listAudioAssets() {
  return [
    ...Object.values(AUDIO_MANIFEST.kana),
    ...Object.values(AUDIO_MANIFEST.prompts),
  ];
}
