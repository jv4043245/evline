document.addEventListener('submit',e=>{
 if(['request','partner','consult'].includes(e.target.id))return;
 e.preventDefault();e.stopImmediatePropagation();
 alert(document.documentElement.lang==='ru'?'Тестовая версия. Заявка не отправлена.':'Тестова версія. Заявку не надіслано.');
},true);