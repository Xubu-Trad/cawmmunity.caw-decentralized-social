// Local script cues only. This suite does not rate a browser's model quality.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('./identify.js',import.meta.url),'utf8');
const normalize=x=>x.normalize('NFC').trim().replace(/\s+/gu,' ').replace(/’/g,"'").toLowerCase();
const infer=runInNewContext(src+'\nlocalHint',{normalize},{timeout:500});
const rows={
  en:'How can we check the new posts independently?',
  ja:'この投稿を読むにはどうすればいいですか。',
  es:'¿Dónde puedo leer las publicaciones de todos?',
  fa:'چطور این پیام را در اینجا بخوانم؟',
  ar:'كيف يمكن أن أقرأ هذا اليوم؟',
  'zh-Hans':'请问在哪里可以查看这些新发布的消息？',
  'zh-Hant':'請問在哪裡可以查看這些新發布的消息？',
  ko:'어디에서 글을 읽을 수 있나요?',
  ru:'Привет всем, как я могу это проверить?',
  tr:'Bu yeni konu için nasıl bir yanıt yazabilirim?',
  pt:'Gostaria de saber se você pode ler minha mensagem hoje.',
  fr:'Bonjour, est-ce que vous pouvez lire mon nouveau message ?',
  de:'Wie kann ich meine neue Nachricht hier lesen?',
  it:'Ciao, vorrei leggere questa nuova risposta per tutti.',
  hi:'मैं यह संदेश कैसे पढ़ सकता हूँ?',
  ur:'میں یہ پیغام کیسے پڑھ سکتا ہوں؟',
  bn:'আমি এই বার্তাটি কীভাবে পড়তে পারি?',
  id:'Aku mau coba membaca sebuah unggahan baru bersama kamu.',
  vi:'Xin chào mọi người hôm nay có gì mới không?',
  th:'ผมจะอ่านข้อความนี้ได้อย่างไร',
  fil:'Kumusta po kayo, paano ko mababasa ang mga bagong mensahe?',
  uk:'Дякую всім, чи можна зараз прочитати це питання?',
  nl:'Hoe kan ik dit nieuwe bericht hier lezen?',
  pl:'Jak mogę tutaj przeczytać tę nową wiadomość?',
  el:'Πού μπορώ να διαβάσω το νέο μήνυμα;',
  he:'איך קוראים את ההודעה החדשה?',
  ro:'Bună, cum pot să citesc acest mesaj?',
  ms:'Bolehkah anda cuba membaca hantaran baharu ini?',
  sw:'Habari yako, nina ujumbe mpya hapa leo.'
};
for (const [expected,s] of Object.entries(rows))test('supported cue '+expected,()=>{
  assert.equal(infer('🐦 '+s+' @the #how https://example.invalid/your/this'),expected);
});
test('ambiguous, mixed, code, handles or address alone need another signal',()=>{
  for(const s of ['','123 🌑','@the #what @guess_why','https://example.invalid/the/new/wallet',
    'what','CAW','現代','見','👍','this is the new message pour vous merci',
    'Terima kasih','here and jetzt','{"value":5}','¿una?','🌑 🐦 🇯🇵'])assert.equal(infer(s),'',s);
});
