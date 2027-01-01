/* 여행정령(v2.9.1). 지도 가방을 멘 곰이 첫 화면·레벨·방문 지도·10초 기록에서 다음에 할 일을 알려 준다.
 * 이 파일이 정하는 것은 셋이다: 정령 그림의 포즈, 기기마다 모양이 다른 이모지를 대신하는 선 아이콘, 첫 화면과 홈 머리 그림의 작은 움직임.
 * 그림과 아이콘은 여기 적힌 이름만 그린다. 모르는 이름은 빈 문자열이라 화면이 깨지지 않는다.
 * 여행 자료에 저장된 표시는 그대로 두고 화면에 그릴 때만 선 아이콘으로 바꾼다(v2.9.2). 짝은 domain/saved-marks.js 한 곳에서 정한다.
 * 나라 국기와 여행자가 적은 글 속의 이모지는 바꾸지 않는다.
 * 움직임은 배경 4px, 정령 6px을 넘지 않고, 움직임 줄이기를 켠 기기에서는 아예 걸지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};

  // 24칸 격자에 두께 1.8로 그은 선. 끝과 모서리를 둥글려 정령 그림과 어울리게 한다.
  const ICONS = Object.freeze({
    sprout: 'M12 21v-9M12 14c0-4-3-6.5-7.5-6.5C4.5 11.5 7.5 14 12 14zM12 11.5c0-4.5 3-7.5 8-7.5 0 5-3 7.5-8 7.5z',
    compass: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z',
    plane: 'M21 3L3 10.5l6.5 3.5L21 3zM21 3l-7.5 18-4-7',
    globe: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3.5 9.5h17M3.5 14.5h17M12 3c3.5 4 3.5 14 0 18M12 3c-3.5 4-3.5 14 0 18',
    mountain: 'M2.5 19.5L9 7.5l4 7 2.5-4 6 9zM7 11.5l2 1.5 2-1.5',
    crown: 'M4.5 18.5h15M4.5 15.5L3 7.5l5 4 4-7 4 7 5-4-1.5 8z',
    spark: 'M11 3.5l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16.5v4M17 18.5h4',
    map: 'M9 4L3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
    ticket: 'M3.5 7h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4zM14 8.5v1.5M14 13.5V15',
    flag: 'M6 21V4M6 5c4-2 7.5 2 12.5 0v8c-5 2-8.5-2-12.5 0',
    book: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5c-3.5-.5-6.5 0-8.5 1.5zM12 6.5V20',
    camera: 'M3.5 8H7l1.7-2.5h6.6L17 8h3.5v11.5h-17zM8.5 13.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0',
    card: 'M3 6h18v12.5H3zM3 10.5h18M7 15h4',
    suitcase: 'M4 8h16v12H4zM9 8V4.5h6V8M9 12v4M15 12v4',
    calendar: 'M4 6h16v14.5H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
    pencil: 'M4 20l1.2-4.5L16.5 4.2l3.3 3.3L8.5 18.8zM14 6.7l3.3 3.3',
    heart: 'M12 20s-8-4.8-8-10.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15.2 12 20 12 20z',
    repeat: 'M5 11a7 7 0 0 1 12-4l2 2M19 4.5V9h-4.5M19 13a7 7 0 0 1-12 4l-2-2M5 19.5V15h4.5',
    thumb: 'M8 11l4-7.5c1.6 0 2.7 1.1 2.7 2.7L14 10h4.8c1.2 0 2 1 1.8 2.2l-1.2 5.8c-.2 1-1 1.5-2 1.5H8zM8 11H4v8.5h4',
    pin: 'M12 21s-6.5-6-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21zM9.7 9.8a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0',
    lock: 'M5 11h14v9.5H5zM8 11V8a4 4 0 0 1 8 0v3M12 14.5V17',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3.5 2',
    letter: 'M3 6h18v12.5H3zM3.5 7l8.5 6.5L20.5 7',
    people: 'M6 8.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3.5 19.5c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5M15.5 5.8a3 3 0 0 1 0 5.4M17 14.3c2.2.7 3.5 2.5 3.5 5.2',
    bubble: 'M3.5 5h17v11.5H12L7.5 20v-3.5h-4z',
    wave: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 15.5c3-3 6 3 9 0s6 3 9 0',
    city: 'M3 20h18M4.5 20V10H10M10 20V4h6v16M16 11h3.5v9M12.5 8h1M12.5 12h1',
    food: 'M7 3v18M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M17 21v-8M17 13c-2 0-3-2-3-5s1.5-5 3-5z',
    spa: 'M4.5 14.5c0 3.5 3.3 5.5 7.5 5.5s7.5-2 7.5-5.5M8.5 4c-1.5 2.2 1.5 3.8 0 6.5M12 3c-1.5 2.2 1.5 4.8 0 7.5M15.5 4c-1.5 2.2 1.5 3.8 0 6.5',
    island: 'M4 20c2-2.5 5-3.5 8-3.5s6 1 8 3.5M12.5 16.5c.5-4 0-6.5-1-9M11.5 7.5C8.5 6 6 7.5 5 10M11.5 7.5c3-2 6-1 7 2M11.5 7.5c0-2.5 1.5-4 4-4',
    temple: 'M4 20h16M4.5 9.5h15L12 4zM7 9.5V17M12 9.5V17M17 9.5V17M5.5 17h13',
    tree: 'M12 21v-5.5M12 3l5 6h-2.5l4 6.5h-13l4-6.5H7z',
    house: 'M3.5 11.5L12 4l8.5 7.5M6 10v10h12V10M10 20v-5.5h4V20',
    moon: 'M19.5 14.5A8.2 8.2 0 1 1 10 4.3a6.5 6.5 0 0 0 9.5 10.2z',
    leaf: 'M5 19C4.5 10.5 10 5 19.5 4.5 19.5 14 13.5 19.5 5 19zM3.5 20.5L13 11',
    cup: 'M5 8.5h11V14a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.4 2.4 0 0 1 0 4.8H16M8.5 3.5v2M12.5 3.5v2',
    tag: 'M4 4h8l8.5 8.5-8 8L4 12zM8.2 8.2h.01',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    phone: 'M7 2.5h10v19H7zM12 6.5v8M9 11.5l3 3 3-3',
    device: 'M7 2.5h10v19H7zM11 18.5h2',
    signal: 'M12 20.5h.01M8.5 16.5a5 5 0 0 1 7 0M5.5 13a9.3 9.3 0 0 1 13 0M2.5 9.5a13.5 13.5 0 0 1 19 0',
    // 지출과 일정의 종류(v2.9.2)
    cake: 'M4 13.5L16.5 6c2.4 1 3.7 3.8 3.7 7.5zM4 13.5h16.2V20H4zM4 16.8h16.2',
    glass: 'M4.5 4.5h15L12 12.5zM12 12.5V20M8 20h8M7.4 7.5h9.2',
    bed: 'M3 19.5V6M3 16h18v3.5M21 16v-2.5a3 3 0 0 0-3-3h-7V16M5.4 12.3a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0',
    bus: 'M5 4.5h14V17H5zM5 11.5h14M7.5 17v2.5M16.5 17v2.5M8.2 14.3h.01M15.8 14.3h.01',
    car: 'M3.5 16.5v-4L6 7h12l2.5 5.5v4zM3.5 12.5h17M6 16.5v2.3M18 16.5v2.3M7 14.5h1M16 14.5h1',
    train: 'M6.5 3.5h11v12h-11zM6.5 10h11M9.3 12.8h.01M14.7 12.8h.01M8.7 15.5l-2.2 5M15.3 15.5l2.2 5M7.7 18h8.6',
    boat: 'M3.5 15h17L18 20H6zM12 3.5V15M12 4.5l6 8h-6M12 7l-4.5 5.5H12',
    bag: 'M5 8h14l1 12.5H4zM8.5 10.8V7a3.5 3.5 0 0 1 7 0v3.8',
    box: 'M4 8l8-4 8 4v8.5l-8 4-8-4zM4 8l8 4 8-4M12 12v8.5',
    cash: 'M3 6.5h18v11H3zM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M6 10v4M18 10v4',
    purse: 'M9 7.5h6M9.5 7.5l-2-4h9l-2 4M9 7.5C5.8 9.8 4 13 4 16c0 3 2 4.5 4.5 4.5h7c2.5 0 4.5-1.5 4.5-4.5 0-3-1.8-6.2-5-8.5',
    swap: 'M4 8.5h14.5M15 5l3.5 3.5L15 12M20 15.5H5.5M9 12l-3.5 3.5L9 19',
    spend: 'M7 17L17 7M9 7h8v8',
    income: 'M17 7L7 17M15 17H7V9',
    scale: 'M12 4v16M7.5 20h9M5 6.5h14M5 6.5l-2.5 7h5zM19 6.5l-2.5 7h5z',
    receipt: 'M6 3.5l2 1.5 2-1.5 2 1.5 2-1.5 2 1.5 2-1.5v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 9.5h6M9 13.5h6',
    // 알림과 안내
    alert: 'M12 4L2.8 19.5h18.4zM12 10v4.5M12 17.2h.01',
    siren: 'M6 17v-4.5a6 6 0 0 1 12 0V17M4.5 17h15v3h-15zM12 2.5V4M4 6l1.2 1M20 6l-1.2 1',
    check: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12.3l2.8 2.8L16 9.5',
    cross: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9 9l6 6M15 9l-6 6',
    info: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 11v5.5M12 7.8h.01',
    bulb: 'M9 17.5h6M10 20.5h4M9 17.5c0-2.5-3-3.8-3-7.5a6 6 0 0 1 12 0c0 3.7-3 5-3 7.5',
    target: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 12h.01',
    star: 'M12 3.8l2.5 5.3 5.8.8-4.2 4 1 5.8-5.1-2.8-5.1 2.8 1-5.8-4.2-4 5.8-.8z',
    medal: 'M7 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0M9 10.8L5.5 3.5h4l2.5 5 2.5-5h4L15 10.8',
    key: 'M4 15.5a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10.8 12.7L20 3.5M16 7.5l3 3M13.5 10l2 2',
    trash: 'M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6',
    save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M7.5 20v-6.5h9V20',
    cloud: 'M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 10.6a4 4 0 0 1-.5 7.9z',
    send: 'M12 15V3.5M8 7l4-3.5L16 7M5 12.5V20h14v-7.5',
    undo: 'M8.5 5L4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3',
    doc: 'M6 3h8.5L19 7.5V21H6zM14 3v5h5M9 12.5h7M9 16h7',
    mic: 'M9 6a3 3 0 0 1 6 0v5.5a3 3 0 0 1-6 0zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6',
    megaphone: 'M4 10v4h3.5L15 18.5v-13L7.5 10zM18 9.5a3.5 3.5 0 0 1 0 5M7.5 14v5h3v-3.5',
    sliders: 'M4 7.5h8M17 7.5h3M12 7.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M4 16.5h3M12 16.5h8M7 16.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
    palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 1.8-1 1.4-2-.5-1.3.3-2.5 1.8-2.5H17a3.5 3.5 0 0 0 3.5-3.7C20.2 7.2 16.5 3.5 12 3.5zM8 10.5h.01M12 7.8h.01M16 10h.01M8 14.5h.01',
    // 날씨와 짐
    sun: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4',
    rain: 'M7 14.5a4 4 0 0 1-.3-8A5.7 5.7 0 0 1 17.6 7.6a3.5 3.5 0 0 1-.4 6.9zM8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3',
    snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
    wind: 'M3 9h11a2.8 2.8 0 1 0-2.8-2.8M3 13h15.5a2.8 2.8 0 1 1-2.8 2.8M3 17h7.5a2 2 0 1 1-2 2',
    drop: 'M12 3.5s6 6.7 6 10.8a6 6 0 0 1-12 0C6 10.2 12 3.5 12 3.5z',
    coat: 'M9 4L4.5 7l-1 8H7v5.5h10V15h3.5l-1-8L15 4l-3 3.5zM12 7.5v13',
    boots: 'M7 3.5h6v8l6 3.3c1 .6 1.5 1.6 1.5 3.2H7zM7 18v2.5h13.5V18M10 7.5h3',
    pill: 'M4 20a4.6 4.6 0 0 1 0-6.5L13.5 4A4.6 4.6 0 0 1 20 10.5L10.5 20A4.6 4.6 0 0 1 4 20zM8.7 8.8l6.5 6.5',
    plug: 'M9 3.5V8M15 3.5V8M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4',
    backpack: 'M6 20.5V11a6 6 0 0 1 12 0v9.5zM9.5 5.5v-2h5v2M9 20.5V15h6v5.5M9 11h6',
    tired: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 10h2M14 10h2M10 15.5a2 1.8 0 1 0 4 0a2 1.8 0 1 0-4 0',
    skip: 'M4 6l7.5 6L4 18zM12.5 6l7.5 6-7.5 6z',
    copy: 'M8.5 8h11v12.5h-11zM5 16V3.8h10.5',
    // 화면 틀의 단추(v3.0.1)
    chart: 'M4 20.5v-7h4v7zM10 20.5V9h4v11.5zM16 20.5v-17h4v17z',
    gear: 'M10.3 5.2L10.6 2.7L13.4 2.7L13.7 5.2L15.6 6L17.6 4.4L19.6 6.4L18 8.4L18.8 10.3L21.3 10.6L21.3 13.4L18.8 13.7L18 15.6L19.6 17.6L17.6 19.6L15.6 18L13.7 18.8L13.4 21.3L10.6 21.3L10.3 18.8L8.4 18L6.4 19.6L4.4 17.6L6 15.6L5.2 13.7L2.7 13.4L2.7 10.6L5.2 10.3L6 8.4L4.4 6.4L6.4 4.4L8.4 6zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    back: 'M14.5 5L7.5 12l7 7',
    next: 'M9.5 5l7 7-7 7',
    up: 'M5 14.5l7-7 7 7',
    close: 'M6 6l12 12M18 6L6 18',
    done: 'M5 12.5l4.7 4.7L19.5 7',
    more: 'M4.7 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0M11.2 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0M17.7 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0',
    search: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.3 15.3l5.2 5.2',
    route: 'M4 18.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M15.6 5.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M8.4 18.5h7.1a3.3 3.3 0 0 0 0-6.6h-7a3.2 3.2 0 0 1 0-6.4h7.1',
    fix: 'M9 4h6M10 4v5.5l-3 4h10l-3-4V4M12 13.5V21',
    sos: 'M5 4h3.6l1.7 4.4-2.2 1.6a11.5 11.5 0 0 0 5.9 5.9l1.6-2.2 4.4 1.7V19a1.8 1.8 0 0 1-1.8 1.8C10.7 20.8 3.2 13.3 3.2 5.8A1.8 1.8 0 0 1 5 4zM17.5 3v6M14.5 6h6',
    download: 'M12 4v11.5M7.5 11l4.5 4.5 4.5-4.5M4.5 16v4.5h15V16',
    down: 'M5 9.5l7 7 7-7',
    updown: 'M8 8l4-4 4 4M8 16l4 4 4-4M12 4.5v15',
    external: 'M13.5 4H20v6.5M20 4l-9 9M18 14v6H4V6h6.5',
    expand: 'M4 9.5V4h5.5M20 9.5V4h-5.5M4 14.5V20h5.5M20 14.5V20h-5.5',
    shrink: 'M9.5 4v5.5H4M14.5 4v5.5H20M9.5 20v-5.5H4M14.5 20v-5.5H20',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM9.3 12a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0',
    hide: 'M4 4l16 16M9.6 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.8 3.5M6.2 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1M10 10.3a2.7 2.7 0 0 0 3.7 3.7',
    photo: 'M3.5 5h17v14.5h-17zM3.5 16l5-5 4.5 4.5 2.5-2.5 5 4.5M14.5 9.3h.01',
    print: 'M7 9V3.5h10V9M7 17H3.5V9h17v8H17M7 14.5h10v6H7z',
    clip: 'M8.5 5H5v15.5h14V5h-3.5M8.5 3.5h7V7h-7zM8.5 13l2.5 2.5 4.5-4.5',
    calc: 'M5.5 3h13v18h-13zM8.5 6.5h7V10h-7zM8.7 13.5h.01M12 13.5h.01M15.3 13.5h.01M8.7 17.2h.01M12 17.2h.01M15.3 17.2h.01',
    wallet: 'M17.5 7.5V4H6a2 2 0 0 0 0 4h14.5v12H6a2 2 0 0 1-2-2V6M16.5 13.8h.01',
    speaker: 'M4 9.5v5h3.5l5 4v-13l-5 4zM16 9a4.2 4.2 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
    shield: 'M12 3l7.5 2.8v5.7c0 4.6-3 7.7-7.5 9.5-4.5-1.8-7.5-4.9-7.5-9.5V5.8zM8.8 11.8l2.3 2.3 4.2-4.4',
    aid: 'M3.5 8h17v12h-17zM9 8V4.5h6V8M12 11v6M9 14h6',
    thermo: 'M10 14V5.5a2 2 0 0 1 4 0V14a4 4 0 1 1-4 0zM12 9.5V17',
    fire: 'M12 21c-4 0-6.5-2.6-6.5-6.2 0-3.2 2-5 3.2-7.3.6 1.2 1.3 1.9 2.2 2.4 0-2.8.8-5.2 2.6-6.9.3 3.3 5 6.3 5 11.7 0 3.7-2.6 6.3-6.5 6.3z',
    call: 'M5 4h3.6l1.7 4.4-2.2 1.6a11.5 11.5 0 0 0 5.9 5.9l1.6-2.2 4.4 1.7V19a1.8 1.8 0 0 1-1.8 1.8C10.7 20.8 3.2 13.3 3.2 5.8A1.8 1.8 0 0 1 5 4z',
    square: 'M4.5 4.5h15v15h-15z',
    spinner: 'M12 3a9 9 0 1 0 9 9',
    share: 'M15.3 5.8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3.7 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15.3 18.2a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8.4 10.8l7.2-3.8M8.4 13.2l7.2 3.8',
    square: 'M5.5 4.5h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z',
    briefcase: 'M4.5 8h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM8.5 8V5.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1V8M3.5 13h17M12 12v2.5',
    notebook: 'M7 3.5h11.5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM4 7.5h4M4 12h4M4 16.5h4M11.5 7.5h4.5v3h-4.5z',
    orbit: 'M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 12m-7.5 0a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0M19.5 6.5m-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0'
  });

  // 지출·일정의 종류 → 아이콘. 저장되는 값은 종류 이름이다.
  const CATS = Object.freeze({
    meal: 'food', food: 'food', snack: 'cake', drink: 'glass', beverage: 'cup', cafe: 'cup', lodging: 'bed', hotel: 'bed', transport: 'bus', transit: 'bus',
    flight: 'plane', rental: 'car', tour: 'ticket', shopping: 'bag', etc: 'box'
  });

  // 방문 지도에서 고르는 종류 → 아이콘. 저장된 값은 종류 이름뿐이라 그림을 바꿔도 기록은 그대로다.
  const TAGS = Object.freeze({ 바다: 'wave', 산: 'mountain', 도시: 'city', 음식: 'food', 온천: 'spa', 섬: 'island', 역사: 'temple', 자연: 'tree', 골목: 'house', 야경: 'moon', 힐링: 'leaf', 카페: 'cup' });

  // 이름(파일 이름과 같다) → [너비, 높이]. 새 그림은 sw.js 목록에도 적어야 배포되고 오프라인에서 보인다.
  const POSES = Object.freeze({ map: [376, 438], sprout: [231, 225], pencil: [231, 225], pin: [376, 662] });

  const VISIBILITY = Object.freeze({ private: 'lock', link: 'people', public: 'globe' });

  const own = (table, name) => Object.prototype.hasOwnProperty.call(table, name) ? table[name] : null;

  function iconHtml(name) {
    const pathHtml = own(ICONS, name);
    return pathHtml ? `<svg class="spirit-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${pathHtml}"/></svg>` : '';
  }

  // 여행 자료에 저장된 표시의 아이콘 이름은 domain/saved-marks.js가 안다.
  const markName = mark => T.SavedMarks.nameOf(mark);
  const markIconHtml = mark => iconHtml(markName(mark));
  // 종류를 모르면 부르는 쪽이 정한 아이콘을 그린다.
  const catIconHtml = (cat, fallback = 'card') => iconHtml(own(CATS, cat) || fallback);

  // 일정 한 곳의 아이콘. 저장된 표시가 더 자세하므로 먼저 보고, 카드 표시는 종류를 모를 때 적히던 값이라 종류로 다시 고른다.
  // '이동/교통'(flight)은 비행기만이 아니다. 적힌 글로 가리고(domain/transit-kind.js), 저장된 택시 표시는 앱이 붙인 값이라 맨 뒤에 본다.
  function spotIconHtml(spot) {
    const name = markName(spot?.typeIcon);
    if (spot?.cat !== 'flight') return name && name !== 'card' ? iconHtml(name) : catIconHtml(spot?.cat, 'pin');
    const title = spot.title || spot.name, saved = ['plane', 'train', 'bus', 'boat'].includes(name) ? name : '';
    return iconHtml(T.TransitKind.of(title) || saved || (T.TransitKind.airport(title) ? 'plane' : 'car'));
  }

  // 여행 자료의 이름표: 맨 앞에 저장된 표시가 붙어 있으면 아이콘으로 바꾼다. 글은 이스케이프한다.
  function labelHtml(value) {
    const { name, text } = T.SavedMarks.split(value);
    return name ? `${iconHtml(name)} ${escapeHtml(text)}` : escapeHtml(text);
  }

  // 국기나 여행 표지처럼 표시 하나만 놓는 자리. 국기는 그대로, 비어 있으면 fallback 아이콘이다.
  const emblemHtml = (value, fallback = 'pin') => String(value || '').trim() ? (markIconHtml(value) || escapeHtml(value)) : iconHtml(fallback);

  // 마크업에 <span data-spirit-icon="이름">으로 적은 자리를 채운다.
  function fillIcons(scope) {
    for (const slot of scope.querySelectorAll('[data-spirit-icon]')) if (!slot.firstElementChild) slot.innerHTML = iconHtml(slot.dataset.spiritIcon);
  }

  // 마크업의 아이콘 자리 하나를 다른 아이콘으로 바꾼다.
  function setIcon(element, name) {
    if (!element) return false;
    element.dataset.spiritIcon = name;
    element.innerHTML = iconHtml(name);
    return true;
  }

  const tagIconHtml = tag => iconHtml(own(TAGS, tag) || 'tag');
  const visibilityIconHtml = id => iconHtml(own(VISIBILITY, id) || 'lock');

  // 옆에 늘 같은 뜻의 글이 있으므로 읽어 주는 이름은 비운다.
  function poseHtml(name) {
    const size = own(POSES, name);
    if (!size) return '';
    const nameHtml = name; // 위 표에 있는 이름만 여기까지 온다
    return `<img class="spirit-pose spirit-pose-${nameHtml}" src="icons/spirit/${nameHtml}.webp" width="${Number(size[0])}" height="${Number(size[1])}" alt="" loading="lazy" decoding="async">`;
  }

  // 첫 화면과 홈 머리 그림: 손가락이나 마우스, 스크롤을 따라 배경과 정령이 서로 다르게 조금 움직인다.
  function bindHero(hero) {
    if (!hero || hero.dataset.spiritBound) return false;
    hero.dataset.spiritBound = '1';
    const calm = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const clamp = value => Math.max(-1, Math.min(1, value));
    let x = 0, y = 0, frame = 0;
    const draw = () => {
      frame = 0;
      const still = calm?.matches || hero.hidden;
      hero.style.setProperty('--spirit-x', still ? '0' : x.toFixed(3));
      hero.style.setProperty('--spirit-y', still ? '0' : y.toFixed(3));
    };
    const queue = () => { if (!frame) frame = root.requestAnimationFrame(draw); };
    hero.addEventListener('pointermove', event => {
      const box = hero.getBoundingClientRect();
      x = clamp((event.clientX - box.left) / Math.max(1, box.width) * 2 - 1);
      queue();
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { x = 0; queue(); }, { passive: true });
    root.addEventListener('scroll', () => { if (hero.hidden) return; y = clamp(root.scrollY / 400); queue(); }, { passive: true });
    calm?.addEventListener?.('change', queue);
    return true;
  }

  T.TravelSpirit = Object.freeze({
    iconHtml, tagIconHtml, visibilityIconHtml, markIconHtml, catIconHtml, spotIconHtml, labelHtml, emblemHtml, fillIcons, setIcon, poseHtml, bindHero,
    icons: Object.freeze(Object.keys(ICONS)), poses: Object.freeze(Object.keys(POSES))
  });

  if (root.document) {
    const start = () => { fillIcons(root.document); for (const id of ['demo-onboarding-offer', 'hub-spirit-hero']) bindHero(root.document.getElementById(id)); };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
