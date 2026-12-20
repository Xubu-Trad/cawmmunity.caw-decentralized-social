// Conservative language hints for public text. No translation is invented here.
// No location, system locale, name, cookies or other posts are used as evidence.
function localHint(text) {
  const body=normalize(text).replace(/(?:https?:\/\/|www\.)[^\s]+|[@#][\p{L}\p{N}_-]+/gu,' ');
  const letters=body.match(/\p{L}/gu)||[];
  if(letters.length<4)return '';
  const enough=rx=>letters.filter(c=>rx.test(c)).length>=letters.length*.76;
  const kanas=body.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)||[];
  if(kanas.length>=2&&enough(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u))return 'ja';
  if(enough(/\p{Script=Hangul}/u))return 'ko';
  if(enough(/\p{Script=Thai}/u))return 'th';
  if(enough(/\p{Script=Bengali}/u))return 'bn';
  if(enough(/\p{Script=Greek}/u))return 'el';
  if(enough(/\p{Script=Hebrew}/u))return 'he';
  if(enough(/\p{Script=Han}/u)&&!kanas.length){
    const a=new Set(body.match(/[这为说现个们后边线龙时发标关与网让试读画账问来还没对验录爱请钱里]/gu)||[]).size;
    const b=new Set(body.match(/[這為說現個們後邊線龍時發標關與網讓試讀畫帳問來還沒對驗錄愛請錢裡]/gu)||[]).size;
    return a>=2&&!b?'zh-Hans':b>=2&&!a?'zh-Hant':'';
  }
  const script=enough(/\p{Script=Latin}/u)?'latin':
    enough(/\p{Script=Arabic}/u)?'arabic':
    enough(/\p{Script=Cyrillic}/u)?'cyrillic':
    enough(/\p{Script=Devanagari}/u)?'hindi':'';
  if(!script)return '';
  const words=new Set(body.match(/[\p{L}\p{M}]+/gu)||[]);
  let best=0,next=0,answer='';
  for(const [lang,tokens] of cues[script]){
    let score=0;
    for(const term of tokens)if(words.has(term))score++;
    if(score>best){next=best;best=score;answer=lang}
    else if(score>next)next=score;
  }
  // Require distinct words, no ties, and a clear margin. Geared toward
  // abstention on short names, mixed text, unrecognized languages and code.
  if(best<2||best-next<2)return '';
  if(next<=1)return answer;
  // Shared vocabulary (including Indonesian and Malay) alone is not
  // contradictory. Still abstain if the runner-up has unshared evidence.
  const selected=cues[script].find(([id])=>id===answer)[1];
  for(const [id,tokens] of cues[script]){
    if(id===answer)continue;
    let matches=0,unshared=false;
    for(const word of words)if(tokens.has(word)){
      matches++;
      if(!selected.has(word))unshared=true;
    }
    if(matches>=2&&unshared)return '';
  }
  return answer;
}
const cues=Object.fromEntries(Object.entries({
  latin:{
    en:'the this that those these what when where how why with about during your their our you from should could would are here have been was can will just trying works there going help need good thanks hello first see welcome found question again new please join share into which posting using tried looking still did testing wallet want everyone thought reply post',
    es:'este esta esto estas como cómo los las del una pero cuando donde dónde aquí buenos días gracias quiero por nos puedo pueden tiene eso desde para todos les estoy gusta ustedes también cuenta funciona publicaciones probando nuevo ayuda imagen alguien mensaje respuesta que con más porque muy tengo cambiar favor bien hola participar',
    pt:'esse essa isto você vocês não também com pelo pela hoje aqui minha queria como está estão ainda muito ajuda sou estou gostaria uma meu obrigado pode podem para mensagem preciso postar todos quero nova resposta mundo mais novo sobre testar primeira imagens fazer carteira gente alguém conseguir',
    fr:'les des est avec pour très dans voici mon mes nous vous votre notre que qui bonjour merci comment cette une pas sur plus tout compte publier peux ici quel bien monde encore beaucoup veux aussi aimerais suis nouveau message aide voir nouvelle quand pourquoi fonctionne car essayer site maintenant',
    de:'der die das dem den ein eine einer einen ist sind wie für aus diese und auf ich wir mit auch schon hier meine kann hast du ihr noch nicht von danke alle guten bitte möchte finde fragen lesen habe mein geht funktioniert können jemand wo über gerne neue sehen',
    it:'gli che questa questo dal della nella anche non come sono grazie ciao per una con tutti voglio vorrei posso aiuto già ancora molto più funziona leggere vedere mi nuova mio puoi quale quando provare qui cosa un altro dove chiedo rispondere fatto bene primo ho il quanto',
    tr:'bir merhaba teşekkür ederim için bu nasıl neden istiyorum ben yeni yardım bugün burada şimdi herkese çok değil yazı oldu var yine kadar yapabilir çalışıyor gönderi konu olan ne güzel görmek herkes başka daha yorum hesabı deniyorum beni hakkında hemen ilk gönderiler cüzdan nerede',
    id:'aku apakah tidak bisa ini untuk dari kita dengan saya yang ingin sudah teman ada baru bagaimana sedang di sini terima kasih kamu coba tolong apa kabar baik masih berhasil akan pesan punya juga membantu membaca banyak kalian mau mencoba lebih melihat sekarang tentang unggahan balasan sebuah dapat siapa',
    ms:'saya anda ingin boleh akan apakah untuk ini dengan yang tidak baharu membaca daripada masih bolehkah bagaimana juga sudah kawan hendak ada berkongsi hantaran akaun mesej terima kasih perlu tolong balasan melihat tentang muat turun ialah sedang adakah dalam semua sini ramai cuba menggunakan begitu berjaya apa khabar hari',
    vi:'xin chào bạn tôi của này đó có giúp không làm thế nào một người muốn đang rất ơn mọi bài được ở chúng ta đã từ cho mới đây đọc vào cùng biết thể sao hãy thấy nhiều thử việc với hôm nay và các đăng tin những',
    fil:'ang mga sa ba po ako ito at na ko ay nang para hindi isang may salamat kumusta kayong paano din tayo aking ninyo ngayon puwede inyong saan tumulong sino lahat gusto mabasa mong naman maaari dito bago ka lang kay bakit pa rin tungkol pag',
    nl:'het de een wat kan voor ik dit deze niet van mijn hier zijn ook jullie je dank met nog wil maar waar kunnen hoe werkt bericht graag iedereen zich naar goed nieuwe over lezen helpen zie nu heb uit heeft iemand plaatsen',
    pl:'jak się jest to dla nie można czy dziękuję dziś jestem co tego ten ale tutaj mam chciałbym zrobić działa swoim już mnie do przez mogę pomóc więcej posty wiadomość dobry mój dlaczego odpowiedź proszę wszystkich chcę gdzie bardzo',
    ro:'pentru cum este care din sunt eu nu acest asta aici să îmi și mai dacă mult aș ce pot unde am acum vă mulțumesc nou mesaj persoană cine rog merge ajutor postare despre mea sau un vreau cu aceasta poate bună',
    sw:'kwa habari yako mimi wewe ya huu hii nini sasa sana jinsi katika hapa na kama leo unaweza nifanye nina kuwa asante vizuri hivyo mtu hata kuhusu ujumbe mpya asubuhi tunataka wapi tena zaidi msaada kusoma yangu hiyo kila zangu pia kufanya',
  },
  arabic:{
    ar:'ما هذا هذه هنا في ذلك كان شكرا كيف من على إلى أي أنا يمكن هل لا يعمل أن إذا لكم عند التي مع كل أريد لماذا اليوم الآن هناك تجربتي مساعدة صباح الخير مرحبا أحب القراءة جديد لدي يمكنني الموقع الجميع لي مرة أين ماذا شكراً',
    fa:'سلام من برای این آن است هست در به از که شما خیلی چرا می با را اینجا امروز هم چه شده کردم ولی بله دارم پیام چطور کار خوب یک ممنون کسی میشه نیست دیگه کنم همه میخواهم هنوز لطفا آیا بیشتر رو بود',
    ur:'آپ یہ میں کیا کی ہے ہیں سلام کیسے نہیں سے کو کہ اور کے بہت اپنی مدد کر ایک پر تھا ہوں لیے جو کوئی کام شکریہ آج رہا یہاں سب بھی مزید پڑھ اب کا چاہئے مجھے میری کیوں کرنا ہو ابھی',
  },
  cyrillic:{
    ru:'это этот эта эти как где я мы на меня нужно вам мой кто хочу спасибо еще ещё всем привет здесь почему всё для мне можно просто был если работает очень хорошо будет что сейчас сегодня первый сделать вопрос уже есть помогите сообщение ответ было бы новую снова',
    uk:'це цей що тут ви він дякую можна ваш мені який усім всім питання допомогти для нам працює хочу чому треба зараз багато так нового трохи було привіт сьогодні мій буде звернутися тепер як вже новий чи більше',
  },
  hindi:{hi:'यह है हैं क्या कैसे कि और यहाँ इस को आप धन्यवाद एक में के लिए साथ अभी नहीं से मेरा काम पर हम मुझे रहा बहुत गया आज मैं क्यों कर हूँ कोई करते चाहिए आपका मेरे किया'}
}).map(([group,list])=>[group,Object.entries(list).map(([id,row])=>[id,new Set(row.split(' '))])]));

function edges(text){
  const lead=text.match(/^[\s\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f\u200d]*/u)[0];
  const rest=text.slice(lead.length).replace(/^[¿¡]/u,'');
  const tail=rest.match(/[\s\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f\u200d]*$/u)[0];
  return {lead,body:rest.slice(0,rest.length-tail.length),tail};
}
