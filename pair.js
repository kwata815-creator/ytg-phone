'use strict';
const title=document.getElementById('title'), info=document.getElementById('info'), btn=document.getElementById('allow');
function show(head, text) { title.textContent=head;info.textContent=text;btn.hidden=true; }
function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
function decode(s) {
  return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
}
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
const installed=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
async function init() {
  const parts=location.hash.slice(1).split('.');
  if(parts.length!==4 || !/^[0-9a-f]{40}$/.test(parts[0]) || !/^[a-zA-Z0-9_-]{43}$/.test(parts[1]) ||
    !/^[a-zA-Z0-9_-]{87}$/.test(parts[2]) || !/^\d{10}$/.test(parts[3])) {
    if(localStorage.getItem('paired') && Notification.permission==='granted')
      return show('YTG 通知','登録済みです。この画面は閉じてかまいません。');
    return show('Macから始めます','YTGの設定で「スマホを登録」を押し、表示されたQRコードをスマホのカメラで読み取ってください。');
  }
  const [id,secret,pub,expires]=parts;
  if(localStorage.getItem('paired')===id && window.Notification?.permission==='granted')
    return show('登録済みです','この画面は閉じてかまいません。');
  if(Date.now()>Number(expires)*1000)return show('QRの有効期限が切れました','MacのYTGで新しいQRを表示してください。');
  if(ios && !installed)return show('最初の1回だけ','Safariの共有ボタンから「ホーム画面に追加」を選びます。「Webアプリとして開く」があればオンにし、追加した「YTG 通知」を開いてください。');
  if(!('serviceWorker' in navigator) || !window.PushManager || !window.Notification)
    return show('このブラウザでは登録できません','AndroidはChrome、iPhoneはSafariからホーム画面に追加したYTG 通知を開いてください。');
  await navigator.serviceWorker.register('./sw.js',{scope:'./'});
  const reg=await navigator.serviceWorker.ready;
  btn.hidden=false;
  btn.onclick=async()=>{
    btn.disabled=true;
    try {
      const permission=await Notification.requestPermission();
      if(permission!=='granted')return show('通知が許可されていません','スマホの設定でこのサイトの通知を許可し、QRをもう一度読み取ってください。');
      if(Date.now()>Number(expires)*1000)throw Error();
      let sub=await reg.pushManager.getSubscription();
      if(sub && encode(new Uint8Array(sub.options.applicationServerKey))!==pub) {
        if(!confirm('このスマホのYTG通知を別の登録に切り替えますか？'))return;
        await sub.unsubscribe();sub=null;
      }
      sub=sub || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(pub)});
      const key=await crypto.subtle.importKey('raw',decode(secret),'AES-GCM',false,['encrypt']);
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(sub)));
      const body=encode(new Uint8Array([...iv,...new Uint8Array(encrypted)]));
      info.textContent='Macに登録しています。YTGを開いたままお待ちください。';
      const resp=await fetch('https://ppng.io/ytgp-'+id,{method:'POST',signal:AbortSignal.timeout(35000),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',body});
      if(!resp.ok || !(await resp.text()).toLowerCase().includes('sent successfully'))throw Error();
      localStorage.setItem('paired',id);
      history.replaceState(null,'','./');
      show('Macに送信しました','「YTG 通知を設定しました」が届いたら登録完了です。届かない場合はMacのYTGで登録状態を確認してください。');
    } catch {info.textContent='接続できませんでした。MacでYTGを開いたまま、もう一度お試しください。';}
    finally {btn.disabled=false;}
  };
}
init().catch(()=>show('登録を開始できません','通常のブラウザでQRコードを開き直してください。'));
