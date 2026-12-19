const {chromium}=require('playwright');const fs=require('fs');const crypto=require('crypto');
const list=JSON.parse(process.argv[2]);
const F=n=>'data:font/woff2;base64,'+fs.readFileSync(''+__dirname+'/../public/home/'+n).toString('base64');const fh=F('assistant-hebrew.woff2'),fl=F('assistant-latin.woff2');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:675}});
const out={};
for(const [slug,title] of list){
 const html=`<!doctype html><html dir="ltr"><head><style>
 @font-face{font-family:A;src:url(${fh})}@font-face{font-family:A;src:url(${fl});unicode-range:U+0000-00FF}
 body{margin:0;width:1200px;height:675px;background:#0d0d0d;color:#fff;font-family:A,sans-serif;position:relative;overflow:hidden}
 .r{position:absolute;left:-150px;top:50%;width:620px;height:620px;translate:0 -50%;border-radius:50%;background:radial-gradient(circle,#0d0d0d 0 9%,#c11618 9.5% 22%,#0d0d0d 22.5% 34%,#f2f2f2 34.5% 47%,#0d0d0d 47.5% 60%,#c11618 60.5% 76%,transparent 76.5%);opacity:.95}
 h1{position:absolute;right:80px;left:520px;text-align:right;top:50%;translate:0 -50%;margin:0;font-weight:800;font-size:${title.length>34?64:title.length>20?78:96}px;line-height:1.1;text-wrap:balance}
 .b{position:absolute;right:80px;bottom:56px;font-size:30px;font-weight:700;color:#d8d8d8}.b i{display:inline-block;width:14px;height:14px;border-radius:50%;background:#c11618;margin-left:12px}
 </style></head><body><div class="r"></div><h1 dir="rtl">${title}</h1><div class="b" dir="rtl"><i></i>סהר פרסום ותקשורת</div></body></html>`;
 await p.setContent(html);await p.evaluate(()=>document.fonts.ready);
 const name=crypto.createHash('md5').update(slug).digest('hex').slice(0,10)+'.jpg';
 await p.screenshot({path:__dirname+'/../public/covers/'+name,type:'jpeg',quality:86});
 out[slug]='/covers/'+name;}
await b.close();})();
