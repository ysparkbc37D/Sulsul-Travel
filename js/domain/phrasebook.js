/* 현지 회화 (v2.9.9, SulsulTravel.Phrasebook). DOM과 저장소에 의존하지 않는다.
 * v2.9.8까지는 스페인어가 기본값이었다. 제주·이집트·벨기에 여행에서도, 인천에서 떠나는 날의 도쿄 여행에서도
 * '서바이벌 스페인어 필수 10문장'이 열렸다(실록 204호). 이제 그날의 나라와 도시로 말을 고르고, 없으면 없다고 말한다.
 *   forCountry(code, city)     그 나라(도시)에서 보일 말 {lang, missing, note}. 우리에게 없는 말이면 영어와 missing:true
 *   choose(trip, dayIndex)     오늘 보일 말과 까닭 {lang, langs, note}. langs는 이 여행에서 쓰는 말
 *   cards(lang)                그 말의 문장 [{id, meaning, phrase, read, tip}]
 *   taxi(lang)                 기사님 카드에 쓰는 한 문장 {name, phrase}
 *   speech(lang, phrase)       소리로 읽힐 글과 음성 이름 {text, voice}
 * 약국·병원·경찰에서 쓰는 말은 SOS 카드(companion-modals-ui.js)에만 둔다.
 * 문장은 우리가 적은 것이라 원어민의 확인을 받지 않았다. 고칠 때는 뜻(MEANINGS)과 어긋나지 않게 함께 고친다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};

  const LANGS = Object.freeze({
    en: { label: '영어', voice: 'en-US' }, ja: { label: '일본어', voice: 'ja-JP' },
    zh: { label: '중국어(간체)', voice: 'zh-CN' }, 'zh-TW': { label: '중국어(번체)', voice: 'zh-TW' },
    th: { label: '태국어', voice: 'th-TH' }, vi: { label: '베트남어', voice: 'vi-VN' }, id: { label: '인도네시아어', voice: 'id-ID' },
    es: { label: '스페인어', voice: 'es-ES' }, fr: { label: '프랑스어', voice: 'fr-FR' }, it: { label: '이탈리아어', voice: 'it-IT' },
    de: { label: '독일어', voice: 'de-DE' }, pt: { label: '포르투갈어', voice: 'pt-PT' }, 'pt-BR': { label: '포르투갈어(브라질)', voice: 'pt-BR' },
    tr: { label: '튀르키예어', voice: 'tr-TR' }
  });

  const MEANINGS = Object.freeze({
    hello: '안녕하세요.', thanks: '감사합니다.', sorry: '실례합니다.',
    card: '카드로 낼 수 있나요?', price: '이거 얼마예요?', bill: '계산해 주세요.',
    recommend: '무엇을 추천하세요?', diet: '맵지 않게 해 주세요.', toilet: '화장실이 어디예요?',
    address: '이 주소로 가 주세요.', luggage: '여기에 짐을 맡겨도 될까요?', photo: '사진 좀 찍어 주시겠어요?',
    help: '도와주세요! 의사가 필요해요.'
  });

  // [현지어, 읽는 법, 이 말에서만 다른 뜻(없으면 MEANINGS)]
  const PHRASES = {
    en: {
      hello: ['Hello.', '헬로.'], thanks: ['Thank you.', '땡큐.'], sorry: ['Excuse me.', '익스큐즈 미.'],
      card: ['Do you accept credit cards?', '두 유 억셉트 크레딧 카즈?'], price: ['How much is this?', '하우 머치 이즈 디스?'], bill: ['Could I have the bill, please?', '쿠드 아이 해브 더 빌, 플리즈?'],
      recommend: ['What do you recommend?', '왓 두 유 레커멘드?'], diet: ['Not spicy, please.', '낫 스파이시, 플리즈.'], toilet: ['Excuse me, where is the restroom?', '익스큐즈 미, 웨어 이즈 더 레스트룸?'],
      address: ['Could you take me to this address, please?', '쿠드 유 테이크 미 투 디스 어드레스, 플리즈?'], luggage: ['Could I leave my luggage here?', '쿠드 아이 리브 마이 러기지 히어?'],
      photo: ['Could you take a photo of us, please?', '쿠드 유 테이크 어 포토 오브 어스, 플리즈?'], help: ['Help! I need a doctor.', '헬프! 아이 니드 어 닥터.']
    },
    ja: {
      hello: ['こんにちは。', '곤니치와.'], thanks: ['ありがとうございます。', '아리가토- 고자이마스.'], sorry: ['すみません。', '스미마센.'],
      card: ['クレジットカードは使えますか？', '쿠레짓토 카-도와 츠카에마스카?'], price: ['これはいくらですか？', '코레와 이쿠라데스카?'], bill: ['お会計をお願いします。', '오카이케-오 오네가이시마스.'],
      recommend: ['おすすめは何ですか？', '오스스메와 난데스카?'], diet: ['わさび抜きでお願いします。', '와사비누키데 오네가이시마스.', '와사비는 빼 주세요.'], toilet: ['トイレはどこですか？', '토이레와 도코데스카?'],
      address: ['この住所までお願いします。', '코노 쥬-쇼마데 오네가이시마스.'], luggage: ['荷物を預けられますか？', '니모츠오 아즈케라레마스카?'],
      photo: ['写真を撮っていただけますか？', '샤신오 톳테 이타다케마스카?'], help: ['助けてください！病院に行きたいです。', '타스케테 쿠다사이! 뵤-인니 이키타이데스.', '도와주세요! 병원에 가고 싶어요.']
    },
    zh: {
      hello: ['你好。', '니하오.'], thanks: ['谢谢。', '셰셰.'], sorry: ['不好意思。', '부하오이쓰.'],
      card: ['可以刷卡或用支付宝吗？', '커이 솨카 훠 용 즈푸바오 마?', '카드나 알리페이로 낼 수 있나요?'], price: ['这个多少钱？', '저거 둬사오 치엔?'], bill: ['服务员，买单！', '푸우위엔, 마이단!'],
      recommend: ['有什么推荐的菜吗？', '여우 선머 투이젠 더 차이 마?'], diet: ['不要香菜，不要太辣。', '부야오 샹차이, 부야오 타이 라.', '고수는 빼고 너무 맵지 않게 해 주세요.'], toilet: ['请问洗手间在哪里？', '칭원 시서우젠 짜이 나리?'],
      address: ['师傅，请带我去这个地址。', '스푸, 칭 다이 워 취 저거 디즈.'], luggage: ['可以寄存行李吗？', '커이 지춘 싱리 마?'],
      photo: ['可以帮我们拍张照吗？', '커이 방 워먼 파이 장 자오 마?'], help: ['请帮帮我！我需要去医院。', '칭 방방 워! 워 쉬야오 취 이위엔.', '도와주세요! 병원에 가야 해요.']
    },
    'zh-TW': {
      hello: ['你好。', '니하오.'], thanks: ['謝謝。', '셰셰.'], sorry: ['不好意思。', '부하오이쓰.'],
      card: ['可以刷卡嗎？', '커이 솨카 마?'], price: ['這個多少錢？', '저거 둬사오 치엔?'], bill: ['麻煩買單。', '마판 마이단.'],
      recommend: ['有推薦的嗎？', '여우 투이젠 더 마?'], diet: ['不要香菜，不要太辣。', '부야오 샹차이, 부야오 타이 라.', '고수는 빼고 너무 맵지 않게 해 주세요.'], toilet: ['請問洗手間在哪裡？', '칭원 시서우젠 짜이 나리?'],
      address: ['麻煩載我到這個地址。', '마판 짜이 워 다오 저거 디즈.'], luggage: ['可以寄放行李嗎？', '커이 지팡 싱리 마?'],
      photo: ['可以幫我們拍張照嗎？', '커이 방 워먼 파이 장 자오 마?'], help: ['請幫幫我！我要去醫院。', '칭 방방 워! 워 야오 취 이위엔.', '도와주세요! 병원에 가야 해요.']
    },
    th: {
      hello: ['สวัสดีครับ/ค่ะ', '사왓디 크랍/카.'], thanks: ['ขอบคุณครับ/ค่ะ', '컵쿤 크랍/카.'], sorry: ['ขอโทษครับ/ค่ะ', '커톳 크랍/카.'],
      card: ['รับบัตรเครดิตไหมครับ/คะ', '랍 밧 크레딧 마이 크랍/카?'], price: ['อันนี้เท่าไหร่ครับ/คะ', '안니 타오라이 크랍/카?'], bill: ['เช็คบิลด้วยครับ/ค่ะ', '첵빈 두아이 크랍/카.'],
      recommend: ['มีเมนูแนะนำไหมครับ/คะ', '미 메누 내남 마이 크랍/카?'], diet: ['ไม่ใส่ผักชี ไม่เผ็ดครับ/ค่ะ', '마이 싸이 팍치, 마이 펫 크랍/카.', '고수는 빼고 맵지 않게 해 주세요.'], toilet: ['ห้องน้ำอยู่ที่ไหนครับ/คะ', '홍남 유 티나이 크랍/카?'],
      address: ['ช่วยไปส่งตามที่อยู่นี้หน่อยครับ/ค่ะ', '추아이 빠이 쏭 땀 티유 니 너이 크랍/카.'], luggage: ['ฝากกระเป๋าไว้ที่นี่ได้ไหมครับ/คะ', '팍 끄라빠오 와이 티니 다이 마이 크랍/카?'],
      photo: ['ช่วยถ่ายรูปให้หน่อยได้ไหมครับ/คะ', '추아이 타이룹 하이 너이 다이 마이 크랍/카?'], help: ['ช่วยด้วย! ต้องการไปโรงพยาบาล', '추아이 두아이! 똥깐 빠이 롱파야반.', '도와주세요! 병원에 가야 해요.']
    },
    vi: {
      hello: ['Xin chào.', '씬 짜오.'], thanks: ['Cảm ơn.', '깜 언.'], sorry: ['Xin lỗi.', '씬 로이.'],
      card: ['Có nhận thẻ tín dụng không?', '꺼 년 테 띤 중 콤?'], price: ['Cái này bao nhiêu tiền?', '까이 나이 바오 니에우 띠엔?'], bill: ['Tính tiền giúp tôi nhé.', '띤 띠엔 줍 또이 녜.'],
      recommend: ['Món nào ngon nhất ạ?', '몬 나오 응온 녓 아?', '어떤 음식이 가장 맛있어요?'], diet: ['Không rau mùi, không cay nhé.', '콤 자우 무이, 콤 까이 녜.', '고수는 빼고 맵지 않게 해 주세요.'], toilet: ['Nhà vệ sinh ở đâu ạ?', '냐 베 신 어 더우 아?'],
      address: ['Làm ơn đưa tôi đến địa chỉ này.', '람 언 드어 또이 덴 디아 치 나이.'], luggage: ['Tôi gửi hành lý ở đây được không?', '또이 그이 하인 리 어 더이 드억 콤?'],
      photo: ['Chụp ảnh giúp chúng tôi được không?', '쭙 아인 줍 쭝 또이 드억 콤?'], help: ['Cứu tôi với! Tôi cần đi bệnh viện.', '끄우 또이 버이! 또이 껀 디 벤 비엔.', '도와주세요! 병원에 가야 해요.']
    },
    id: {
      hello: ['Halo.', '할로.'], thanks: ['Terima kasih.', '트리마 카시.'], sorry: ['Permisi.', '프르미시.'],
      card: ['Bisa bayar pakai kartu kredit?', '비사 바야르 파카이 카르투 크레딧?'], price: ['Ini berapa harganya?', '이니 브라파 하르가냐?'], bill: ['Boleh minta bonnya?', '볼레 민타 본냐?'],
      recommend: ['Apa yang direkomendasikan?', '아파 양 디레코멘다시칸?'], diet: ['Jangan pedas, ya.', '장안 프다스, 야.'], toilet: ['Permisi, toilet di mana?', '프르미시, 토일렛 디 마나?'],
      address: ['Tolong antar saya ke alamat ini.', '톨롱 안타르 사야 크 알라맛 이니.'], luggage: ['Boleh titip koper di sini?', '볼레 티팁 코프르 디 시니?'],
      photo: ['Boleh minta tolong fotokan kami?', '볼레 민타 톨롱 포토칸 카미?'], help: ['Tolong! Saya butuh dokter.', '톨롱! 사야 부투 독터르.']
    },
    es: {
      hello: ['¡Hola!', '올라!'], thanks: ['Muchas gracias.', '무차스 그라시아스.'], sorry: ['Disculpe.', '디스쿨페.'],
      card: ['¿Aceptan tarjeta de crédito?', '아셉딴 따르헤따 데 끄레디또?'], price: ['¿Cuánto cuesta esto?', '꾸안또 꾸에스따 에스또?'], bill: ['La cuenta, por favor.', '라 꾸엔따, 뽀르 파보르.'],
      recommend: ['¿Qué me recomienda?', '께 메 레꼬미엔다?'], diet: ['Sin cilantro y sin picante, por favor.', '신 실란뜨로 이 신 삐깐떼, 뽀르 파보르.', '고수는 빼고 맵지 않게 해 주세요.'], toilet: ['¿Dónde está el baño?', '돈데 에스따 엘 바뇨?'],
      address: ['Por favor, lléveme a esta dirección.', '뽀르 파보르, 예베메 아 에스따 디렉시온.'], luggage: ['¿Puedo dejar mi equipaje aquí?', '뿌에도 데하르 미 에끼빠헤 아끼?'],
      photo: ['¿Puede tomarnos una foto, por favor?', '뿌에데 또마르노스 우나 포또, 뽀르 파보르?'], help: ['¡Ayuda, por favor! Necesito un médico.', '아유다, 뽀르 파보르! 네세시또 운 메디꼬.']
    },
    fr: {
      hello: ['Bonjour.', '봉주르.'], thanks: ['Merci beaucoup.', '메르시 보쿠.'], sorry: ['Excusez-moi.', '엑스퀴제 무아.'],
      card: ['Acceptez-vous la carte bancaire ?', '악셉테 부 라 카르트 방케르?'], price: ["C'est combien ?", '세 콩비앙?'], bill: ["L'addition, s'il vous plaît.", '라디시옹, 실 부 플레.'],
      recommend: ['Que me recommandez-vous ?', '크 므 르코망데 부?'], diet: ["Pas trop épicé, s'il vous plaît.", '파 트로 에피세, 실 부 플레.', '너무 맵지 않게 해 주세요.'], toilet: ["Où sont les toilettes, s'il vous plaît ?", '우 송 레 투알레트, 실 부 플레?'],
      address: ["Pouvez-vous m'emmener à cette adresse ?", '푸베 부 망므네 아 세트 아드레스?'], luggage: ['Puis-je laisser mes bagages ici ?', '퓌주 레세 메 바가주 이시?'],
      photo: ["Pouvez-vous nous prendre en photo, s'il vous plaît ?", '푸베 부 누 프랑드르 앙 포토, 실 부 플레?'], help: ["Au secours ! J'ai besoin d'un médecin.", '오 스쿠르! 제 브주앵 됭 메드생.']
    },
    it: {
      hello: ['Buongiorno.', '부온조르노.'], thanks: ['Grazie mille.', '그라치에 밀레.'], sorry: ['Mi scusi.', '미 스쿠지.'],
      card: ['Accettate carte di credito?', '아체타테 카르테 디 크레디토?'], price: ['Quanto costa questo?', '콴토 코스타 퀘스토?'], bill: ['Il conto, per favore.', '일 콘토, 페르 파보레.'],
      recommend: ['Che cosa mi consiglia?', '케 코사 미 콘실리아?'], diet: ['Non piccante, per favore.', '논 피칸테, 페르 파보레.'], toilet: ["Scusi, dov'è il bagno?", '스쿠지, 도베 일 바뇨?'],
      address: ['Mi può portare a questo indirizzo?', '미 푸오 포르타레 아 퀘스토 인디리초?'], luggage: ['Posso lasciare qui i bagagli?', '포소 라샤레 퀴 이 바갈리?'],
      photo: ['Può farci una foto, per favore?', '푸오 파르치 우나 포토, 페르 파보레?'], help: ['Aiuto! Ho bisogno di un medico.', '아유토! 오 비조뇨 디 운 메디코.']
    },
    de: {
      hello: ['Guten Tag.', '구텐 타크.'], thanks: ['Vielen Dank.', '필렌 당크.'], sorry: ['Entschuldigung.', '엔트슐디궁.'],
      card: ['Kann ich mit Karte zahlen?', '칸 이히 미트 카르테 찰렌?'], price: ['Was kostet das?', '바스 코스테트 다스?'], bill: ['Die Rechnung, bitte.', '디 레히눙, 비테.'],
      recommend: ['Was empfehlen Sie?', '바스 엠프펠렌 지?'], diet: ['Bitte nicht scharf.', '비테 니히트 샤르프.'], toilet: ['Wo ist die Toilette?', '보 이스트 디 토알레테?'],
      address: ['Bitte bringen Sie mich zu dieser Adresse.', '비테 브링겐 지 미히 추 디저 아드레세.'], luggage: ['Kann ich mein Gepäck hier lassen?', '칸 이히 마인 게페크 히어 라센?'],
      photo: ['Könnten Sie bitte ein Foto von uns machen?', '쾬텐 지 비테 아인 포토 폰 운스 마헨?'], help: ['Hilfe! Ich brauche einen Arzt.', '힐페! 이히 브라우헤 아이넨 아르츠트.']
    },
    pt: {
      hello: ['Olá.', '올라.'], thanks: ['Obrigado! / Obrigada!', '오브리가두! / 오브리가다!'], sorry: ['Com licença.', '콩 리센사.'],
      card: ['Aceita cartão de crédito?', '아세이타 카르탕 드 크레디투?'], price: ['Quanto custa isto?', '콴투 쿠스타 이스투?'], bill: ['A conta, por favor.', '아 콘타, 포르 파보르.'],
      recommend: ['O que recomenda?', '우 크 르코멘다?'], diet: ['Sem coentros, por favor.', '셍 코엔트루스, 포르 파보르.', '고수는 빼 주세요.'], toilet: ['Onde fica a casa de banho?', '온드 피카 아 카자 드 바뉴?'],
      address: ['Por favor, leve-me a este endereço.', '포르 파보르, 레브므 아 에스트 엔데레수.'], luggage: ['Posso deixar a minha bagagem aqui?', '포수 데이샤르 아 미냐 바가젱 아키?'],
      photo: ['Pode tirar-nos uma fotografia, por favor?', '포드 티라르누스 우마 포토그라피아, 포르 파보르?'], help: ['Socorro! Preciso de um médico.', '소코후! 프르시주 드 웅 메디쿠.']
    },
    'pt-BR': {
      hello: ['Olá!', '올라!'], thanks: ['Obrigado! / Obrigada!', '오브리가두! / 오브리가다!'], sorry: ['Com licença.', '콩 리센사.'],
      card: ['Aceita cartão de crédito?', '아세이타 카르탕 지 크레지투?'], price: ['Quanto custa isso?', '콴투 쿠스타 이수?'], bill: ['A conta, por favor.', '아 콘타, 포르 파보르.'],
      recommend: ['O que você recomenda?', '우 키 보세 헤코멘다?'], diet: ['Sem coentro, por favor.', '셍 코엔트루, 포르 파보르.', '고수는 빼 주세요.'], toilet: ['Onde fica o banheiro?', '온지 피카 우 바녜이루?'],
      address: ['Por favor, me leve a este endereço.', '포르 파보르, 미 레비 아 에스치 엔데레수.'], luggage: ['Posso deixar minha bagagem aqui?', '포수 데이샤르 미냐 바가젱 아키?'],
      photo: ['Pode tirar uma foto nossa, por favor?', '포지 치라르 우마 포투 노사, 포르 파보르?'], help: ['Socorro! Preciso de um médico.', '소코후! 프레시주 지 웅 메지쿠.']
    },
    tr: {
      hello: ['Merhaba.', '메르하바.'], thanks: ['Teşekkür ederim.', '테셰퀴르 에데림.'], sorry: ['Affedersiniz.', '아페데르시니즈.'],
      card: ['Kredi kartı geçiyor mu?', '크레디 카르트 게치요르 무?'], price: ['Bu ne kadar?', '부 네 카다르?'], bill: ['Hesap, lütfen.', '헤사프, 뤼트펜.'],
      recommend: ['Ne tavsiye edersiniz?', '네 타브시예 에데르시니즈?'], diet: ['Acısız olsun, lütfen.', '아즈스즈 올순, 뤼트펜.'], toilet: ['Tuvalet nerede?', '투발레트 네레데?'],
      address: ['Beni bu adrese götürür müsünüz?', '베니 부 아드레세 괴튀뤼르 뮈쉬뉘즈?'], luggage: ['Bavulumu buraya bırakabilir miyim?', '바불루무 부라야 브라카빌리르 미임?'],
      photo: ['Fotoğrafımızı çeker misiniz?', '포토라프므즈 체케르 미시니즈?'], help: ['İmdat! Bir doktora ihtiyacım var.', '임다트! 비르 독토라 이흐티야즘 바르.']
    }
  };
  const TIPS = {
    th: { hello: '남성은 크랍, 여성은 카로 끝맺어요.' }, pt: { thanks: '남성은 오브리가두, 여성은 오브리가다라고 해요.' }, 'pt-BR': { thanks: '남성은 오브리가두, 여성은 오브리가다라고 해요.' },
    fr: { hello: '가게에 들어가면 먼저 인사해요.' }, zh: { sorry: '사람을 부를 때도 써요.' }, 'zh-TW': { sorry: '사람을 부를 때도 써요.' }, ja: { sorry: '사람을 부를 때도, 사과할 때도 써요.' }
  };

  // 기사님께 보여 드리는 한 문장. 목적지는 이 아래에 크게 적힌다. 한국어는 국내 여행에서 쓴다.
  const TAXI = {
    en: 'Driver, please take me to this location.', ko: '기사님, 여기(목적지)로 가주세요.',
    ja: '運転手さん、ここまでお願いします。', zh: '司机师傅，请带我去这里。', 'zh-TW': '司機先生，請帶我到這裡。',
    th: 'กรุณาพาฉันไปที่นี่ครับ/ค่ะ', vi: 'Làm ơn đưa tôi đến địa chỉ này.', id: 'Tolong antar saya ke tempat ini.',
    es: 'Por favor, lléveme a este lugar.', fr: "S'il vous plaît, emmenez-moi ici.", it: 'Per favore, mi porti in questo posto.',
    de: 'Bitte bringen Sie mich zu diesem Ort.', pt: 'Por favor, leve-me a este lugar.', 'pt-BR': 'Por favor, me leve a este lugar.',
    tr: 'Beni buraya götürür müsünüz, lütfen?'
  };

  const group = (lang, codes) => codes.split(' ').map(code => [code, lang]);
  const COUNTRY_LANG = Object.fromEntries([
    ...group('ja', 'JP'), ...group('zh', 'CN'), ...group('zh-TW', 'TW HK MO'), ...group('th', 'TH'), ...group('vi', 'VN'), ...group('id', 'ID'), ...group('tr', 'TR'),
    ...group('es', 'ES MX PE CL AR BO CO EC UY PY CR PA GT CU DO HN SV NI PR'), ...group('pt', 'PT'), ...group('pt-BR', 'BR'),
    ...group('fr', 'FR MC LU BE NC PF SN MG MA TN DZ'), ...group('it', 'IT SM VA'), ...group('de', 'DE AT LI CH'),
    ...group('en', 'US CA GB IE MT AU NZ SG PH MY IN PK GU MP PW FJ BZ JM BS PG VU WS CK ZA NA BW ZW ZM KE UG GH MU SC RW')
  ]);
  // 한 나라 안에서 말이 다른 도시. 적지 않은 도시는 위 표를 따른다.
  const CITY_LANG = {
    CA: { fr: ['퀘벡', '몬트리올', '몽트랑블랑'] },
    CH: { fr: ['제네바', '로잔', '몽트뢰', '브베', '뇌샤텔'], it: ['루가노', '로카르노', '벨린초나'] },
    BE: { '': ['브뤼허', '브뤼헤', '브뤼주', '겐트', '헨트', '앤트워프', '안트베르펜'] }
  };
  const NOTES = {
    HK: '홍콩은 광둥어를 써요. 소리 내기보다 글자를 보여 주면 잘 통해요.', MO: '마카오는 광둥어를 써요. 소리 내기보다 글자를 보여 주면 잘 통해요.',
    MA: '모로코는 아랍어를 쓰지만 프랑스어도 널리 통해요.', TN: '튀니지는 아랍어를 쓰지만 프랑스어도 널리 통해요.', DZ: '알제리는 아랍어를 쓰지만 프랑스어도 널리 통해요.',
    MG: '마다가스카르에서는 말라가시어와 함께 프랑스어를 써요.', SN: '세네갈은 프랑스어가 공용어예요.', LU: '룩셈부르크에서는 프랑스어와 독일어가 함께 통해요.'
  };

  const has = lang => Object.prototype.hasOwnProperty.call(PHRASES, lang);
  function forCountry(code, city = '') {
    const cities = CITY_LANG[code], place = String(city || '');
    const special = cities && Object.keys(cities).find(lang => cities[lang].some(name => place.includes(name)));
    const lang = special !== undefined ? special : COUNTRY_LANG[code] || '';
    return has(lang) ? { lang, missing: false, note: special === undefined ? NOTES[code] || '' : '' } : { lang: 'en', missing: true, note: '' };
  }

  function choose(trip, dayIndex = 0) {
    const stay = T.TripCities.stay(trip, dayIndex), found = stay.country && stay.basis !== 'home' ? forCountry(stay.country.code, stay.city) : null;
    const langs = [...new Set([found?.lang, ...T.TripCities.abroad(trip).map(country => forCountry(country.code)).filter(item => !item.missing).map(item => item.lang), 'en'].filter(Boolean))];
    const place = stay.city && stay.city !== stay.country?.name ? `${stay.country?.name} ${stay.city}` : stay.country?.name || '';
    const label = LANGS[found?.lang]?.label;
    let note = '이 여행의 나라를 알 수 없어 영어를 보여 드려요. 다른 말은 아래에서 골라 주세요.';
    if (stay.basis === 'home') note = '국내 여행이에요. 필요한 말은 아래에서 골라 주세요.';
    else if (found?.missing) note = `${place}에서 쓰는 말은 아직 준비하지 못해 영어를 보여 드려요.`;
    else if (found) note = [stay.basis === 'next' ? `다음에 가는 ${place} 기준이에요.` : stay.basis === 'past' ? `앞서 다녀온 ${place} 기준이에요.` : `${place} 기준 · ${label}`, found.note].filter(Boolean).join(' ');
    return { lang: found?.lang || 'en', langs, note };
  }

  function cards(lang) {
    const set = PHRASES[has(lang) ? lang : 'en'], tips = TIPS[lang] || {};
    return Object.keys(MEANINGS).map(id => ({ id, meaning: set[id][2] || MEANINGS[id], phrase: set[id][0], read: set[id][1], tip: tips[id] || '' }));
  }
  function taxi(lang) {
    const key = TAXI[lang] ? lang : 'en';
    return { name: key === 'ko' ? '한국어' : LANGS[key].label, phrase: TAXI[key] };
  }
  // 태국어의 크랍/카처럼 고르라고 둘을 적은 곳은 소리로 읽지 않는다.
  function speech(lang, phrase) {
    return { text: String(phrase || '').replace(/ครับ\/(?:ค่ะ|คะ)/g, '').replace(/\s*\/\s*/g, ', ').trim(), voice: (LANGS[lang] || LANGS.en).voice };
  }

  const api = Object.freeze({ LANGS, MEANINGS, forCountry, choose, cards, taxi, speech, has });
  T.Phrasebook = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
