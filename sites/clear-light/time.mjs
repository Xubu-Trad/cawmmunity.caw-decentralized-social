// Reading 16.2. The invitation belongs to a single page. Retain the original
// browser marker, host identity, trusted gesture and account checks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export function patchTiming(client) {
  assert.equal(createHash('sha256').update(client).digest('hex'),
    '8fd49eccebeeb1f3924240c1a43c8df10c5a49cc0f3155ee0ccb6db0d5d308d0');
  function once(a,b) {
    assert.equal(client.split(a).length,2,'Expected exactly one entry guard');
    client=client.replace(a,b);
  }
  once(`      if (!cache(intentKey,JSON.stringify({at:Date.now(),marker,end:lastEnd()}))) {`,
       `      const at=readTime(true);
      if (!Number.isSafeInteger(at) ||
          !cache(intentKey,JSON.stringify({at,window:1,marker,end:lastEnd()}))) {`);
  once(`    if (!choice || !/^[a-f0-9-]{36}$/.test(ids[0]) || choice.marker!==ids[0] ||
        !Number.isSafeInteger(choice.at) || Date.now()<choice.at ||
        Date.now()-choice.at>=maxReturnAge || choice.end!==lastEnd() ||
        performance.getEntriesByType('navigation')[0]?.type==='back_forward') return null;
    return choice;
  }
  localEnd=lastEnd();
  const next=arrival();`,
  `    const accepted=performance.now();
    const now=choice?.window===1?readTime(false):Date.now();
    if (!choice || !/^[a-f0-9-]{36}$/.test(ids[0]) || choice.marker!==ids[0] ||
        (choice.window!==undefined && choice.window!==1) ||
        !Number.isSafeInteger(choice.at) || choice.at<0 || !Number.isSafeInteger(now) ||
        !Number.isFinite(accepted) || accepted<0 || choice.end!==lastEnd() ||
        performance.getEntriesByType('navigation')[0]?.type==='back_forward') return null;
    const age=now-choice.at;
    if (age<0 || age>=maxReturnAge) return null;
    return {at:choice.at,end:choice.end,age,accepted};
  }
  // Clock corrections can move either reading between documents. Take
  // the earlier timestamp at departure and the later one at the return.
  // This interval covers both clock estimates. Never average them or
  // restart the lifetime on this page. Reject disagreement of a full window.
  function readTime(departure) {
    const wall=Date.now(), browser=Math.floor(performance.timeOrigin+performance.now());
    if (!Number.isSafeInteger(wall) || wall<0 || !Number.isSafeInteger(browser) ||
        browser<0 || Math.abs(browser-wall)>=maxReturnAge) return NaN;
    return departure?Math.min(wall,browser):Math.max(wall,browser);
  }
  localEnd=lastEnd();
  const next=arrival();
  // After an accepted return, measure elapsed time in this document. A
  // wall-clock correction must never restart the five-minute window. Keep
  // counting time spent away and expire on either clock, including sleep.
  function timeLeft() {
    if (!next || next.end!==lastEnd()) return 0;
    const elapsed=performance.now()-next.accepted, now=readTime(false);
    if (!Number.isFinite(elapsed) || elapsed<0 || !Number.isSafeInteger(now)) return 0;
    if (now<next.at) return 0;
    return Math.max(0,maxReturnAge-Math.max(now-next.at,next.age+elapsed));
  }`);
  once(`    if (!next || next.end!==lastEnd() || Date.now()-next.at>=maxReturnAge ||`,
       `    if (timeLeft()<=0 ||`);
  once(`          Date.now()<next.at || Date.now()-next.at>=maxReturnAge || next.end!==lastEnd()) {`,
       `          timeLeft()<=0) {`);
  once(`        Math.max(1,next.at+maxReturnAge-Date.now()));`,
       `        Math.max(1,Math.ceil(timeLeft())));`);
  once(`    if (age<0 || age>=maxReturnAge) return null;`,
       `    if (age<0 || age>=maxReturnAge) {
      retryTime=choice.window===1;
      return null;
    }`);
  once(`  localEnd=lastEnd();
  const next=arrival();`,
       `  localEnd=lastEnd();
  let retryTime=false;
  const next=arrival();`);
  once(`  function askHere() {
    if (timeLeft()<=0 ||
        !document.querySelector('.commons') || window.top!==window.self) return;`,
       `  // A time check can fail even after a deliberate return, for example
  // when both clocks move backwards. Never reuse that invitation. Offer
  // another trip through the host, still in public mode. Draft translations
  // follow the page's selected language and its existing review status.
  function restartHere() {
    if (confirmation || document.hidden || window.self!==window.top ||
        scope!=='public' || localEnd!==lastEnd() || !document.querySelector('.commons')) return;
    const text={
      "en": "Sign-in timed out or the clock changed. You’re still browsing as a guest. Try signing in again.",
      "ja": "ログインの有効時間が切れたか、時計の時刻が変わりました。現在はゲストとして閲覧中です。もう一度ログインしてください。",
      "es": "Se agotó el tiempo para iniciar sesión o cambió la hora. Sigues navegando como visitante. Vuelve a iniciar sesión.",
      "fa": "مهلت ورود تمام شده یا ساعت تغییر کرده است. هنوز به‌عنوان مهمان در حال مرور هستید. دوباره وارد شوید.",
      "ar": "انتهت مهلة تسجيل الدخول أو تغيّر الوقت. ما زلت تتصفح كضيف. حاول تسجيل الدخول من جديد.",
      "zh-Hans": "登录超时或时钟发生了变化。你仍在以访客身份浏览。请重新登录。",
      "zh-Hant": "登入逾時或時鐘發生了變化。你仍在以訪客身分瀏覽。請重新登入。",
      "ko": "로그인 시간이 초과되었거나 시계가 변경되었습니다. 현재 게스트로 보고 있습니다. 다시 로그인해 주세요.",
      "ru": "Время входа истекло или изменились показания часов. Вы по-прежнему просматриваете сайт как гость. Войдите ещё раз.",
      "tr": "Giriş süresi doldu veya saat değişti. Hâlâ ziyaretçi olarak geziniyorsunuz. Tekrar giriş yapın.",
      "pt": "O tempo para entrar acabou ou o relógio mudou. Você continua navegando como visitante. Tente entrar novamente.",
      "fr": "Le délai de connexion a expiré ou l’heure a changé. Vous naviguez toujours en mode invité. Essayez de vous reconnecter.",
      "de": "Die Anmeldezeit ist abgelaufen oder die Uhrzeit hat sich geändert. Du bist weiterhin als Gast hier. Bitte melde dich erneut an.",
      "it": "Il tempo per accedere è scaduto o l’ora è cambiata. Stai ancora navigando come ospite. Prova ad accedere di nuovo.",
      "hi": "साइन इन का समय समाप्त हो गया है या घड़ी का समय बदल गया है। आप अभी भी अतिथि के रूप में देख रहे हैं। फिर से साइन इन करें।",
      "ur": "سائن ان کا وقت ختم ہو گیا ہے یا گھڑی کا وقت بدل گیا ہے۔ آپ اب بھی بطور مہمان دیکھ رہے ہیں۔ دوبارہ سائن ان کریں۔",
      "bn": "সাইন ইন করার সময় শেষ হয়েছে বা ঘড়ির সময় বদলেছে। আপনি এখনও অতিথি হিসেবে দেখছেন। আবার সাইন ইন করুন।",
      "id": "Waktu masuk habis atau jam berubah. Anda masih menjelajah sebagai tamu. Silakan masuk lagi.",
      "vi": "Đã hết thời gian đăng nhập hoặc đồng hồ đã thay đổi. Bạn vẫn đang xem với tư cách khách. Hãy đăng nhập lại.",
      "th": "หมดเวลาเข้าสู่ระบบหรือเวลาบนนาฬิกาเปลี่ยนไป คุณยังดูเว็บในฐานะผู้เยี่ยมชมอยู่ โปรดลองเข้าสู่ระบบอีกครั้ง",
      "fil": "Lumipas na ang oras para mag-sign in o nagbago ang oras sa orasan. Bisita ka pa rin. Subukang mag-sign in muli.",
      "uk": "Час для входу вичерпано або час на годиннику змінився. Ви досі переглядаєте сайт як гість. Увійдіть ще раз.",
      "nl": "De aanmeldtijd is verstreken of de klok is veranderd. Je bekijkt de site nog als gast. Meld je opnieuw aan.",
      "pl": "Upłynął czas na zalogowanie lub zmieniła się godzina. Nadal przeglądasz stronę jako gość. Zaloguj się ponownie.",
      "el": "Ο χρόνος σύνδεσης έληξε ή άλλαξε η ώρα. Εξακολουθείτε να βλέπετε τη σελίδα ως επισκέπτης. Δοκιμάστε να συνδεθείτε ξανά.",
      "he": "זמן ההתחברות עבר או שהשעה השתנתה. הגלישה עדיין במצב אורח. אפשר לנסות להתחבר שוב.",
      "ro": "Timpul pentru conectare a expirat sau ora s-a schimbat. Navighezi în continuare ca vizitator. Încearcă să te conectezi din nou.",
      "ms": "Masa untuk log masuk telah tamat atau jam telah berubah. Anda masih melayari sebagai tetamu. Sila log masuk semula.",
      "sw": "Muda wa kuingia umeisha au saa imebadilika. Bado unavinjari kama mgeni. Jaribu kuingia tena."
    };
    const dialog=document.createElement('dialog');
    confirmation=dialog;
    dialog.className='session-retry';
    dialog.dataset.signInRetry='';
    dialog.setAttribute('aria-labelledby','retry-this-tab');
    const copy=document.createElement('p');
    copy.id='retry-this-tab';
    copy.textContent=Object.hasOwn(text,html.lang)?text[html.lang]:text.en;
    const cancel=bind(document.createElement('button'),'tab.guest');
    cancel.type='button';
    cancel.autofocus=true;
    cancel.onclick=dismiss;
    const retry=bind(document.createElement('a'),'feed.signIn');
    retry.href='/signin-with-chatgpt?return_to=%2F';
    retry.target='_top';
    // The regular capture listener must have started a fresh local choice.
    // A scripted tap, stale link or unavailable storage cannot navigate.
    retry.addEventListener('click',event=>{
      if (!event.isTrusted || !dialog.open || confirmation!==dialog ||
          document.hidden || scope!=='public' || localEnd!==lastEnd() ||
          !cache(intentKey) || event.ctrlKey || event.shiftKey ||
          event.metaKey || event.altKey || event.button!==0) event.preventDefault();
    });
    dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.append(copy,cancel,retry);
    document.body.append(dialog);
    dialog.showModal();
  }
  function askHere() {
    if (!document.querySelector('.commons') || window.top!==window.self) return;
    if (retryTime || timeLeft()<=0) return restartHere();`);
  once(`      if (!e.isTrusted || !dialog.open || document.hidden || scope!=='public' ||
          timeLeft()<=0) {
        dismiss();
        return;
      }`,
       `      if (!e.isTrusted || !dialog.open || document.hidden || scope!=='public' ||
          lastEnd()!==next.end) {
        dismiss();
        return;
      }
      if (timeLeft()<=0) {
        dismiss();
        return restartHere();
      }`);
  once(`    setTimeout(()=>{ if (confirmation===dialog) dismiss(); },`,
       `    setTimeout(()=>{
      if (confirmation===dialog) {dismiss();restartHere();}
    },`);
  once(`  if (next) {
    if (document.readyState==='complete') requestAnimationFrame(askHere);`,
       `  if (next || retryTime) {
    if (document.readyState==='complete') requestAnimationFrame(askHere);`);
  return client;
}
