// 模拟漫画数据（每本由若干图片构成章节页面）
const initialComics = [
  {
    id: 1,
    title: "胆大党",
    author: "龙幸伸",
    tags: ["动作", "奇幻"],
    isFree: true,
    cover: "images/胆大党.png",
    pages: ["images/胆大党.png", "images/胆大党1.png"],
    desc: "相信幽灵存在的女生绫濑桃和同年级喜欢超自然现象的超然仔。二人互相否定，为了让对方信服，桃前往传闻有UFO出没的医院废墟，超然仔则是去往灵异地点的隧道……命中注定的恋爱就此展开！？",
    updateTime: "2025-06-01",
    latestChapter: 3,
    rating: 9.4,
    chapters: [
      { no: 1, title: "幽灵与外星人", start: 0, end: 1 },
      { no: 2, title: "战斗开始", start: 2, end: 3 },
      { no: 3, title: "老太婆与老太婆的激战", start: 4, end: 5 },
    ]
  },
  {
    id: 2,
    title: "葬送的芙莉莲",
    author: "山田钟人 / 阿部司",
    tags: ["奇幻", "冒险"],
    isFree: false,
    cover: "images/葬送的芙莉莲.png",
    pages: ["images/葬送的芙莉莲.png","images/葬送的芙莉莲1.png"],
    desc: "打倒魔王“之后”的勇者一行人中，身为魔法使的芙莉莲同时是一个精灵，她和另外三人有着不一样的地方。她对于生活在“之后”的世界、感受到的事情有着不一样的看法……",
    updateTime: "2025-10-16",
    latestChapter: 3,
    rating: 9.7,
    chapters: [
      { no: 1, title: "喜欢的地方", start: 0, end: 1 },
      { no: 2, title: "安静而惬意的时光", start: 2, end: 3 },
      { no: 3, title: "北部高原", start: 4, end: 5 },
    ]
  },
  {
    id: 3,
    title: "名侦探柯南",
    author: "青山刚昌",
    tags: ["推理", "悬疑"],
    isFree: true,
    cover: "images/名侦探柯南.png",
    pages: ["images/名侦探柯南.png","images/名侦探柯南1.png"],
    desc: "故事的主人公是高中生侦探——工藤新一。在一次与他的青梅竹马毛利兰到游乐场约会的时候，新一看到两个黑衣人进行非法交易，因为看的太入神而被另一个黑衣人从后面击昏。那人乘机给他喂下犯罪组织新研制出来的毒药。结果新一虽然幸运的没有死，可是当他醒过来的时候居然变成了小孩的模样",
    updateTime: "2025-1-5",
    latestChapter: 3,
    rating: 9.5,
    chapters: [
      { no: 1, title: "现代的福尔摩斯", start: 0, end: 1 },
      { no: 2, title: "变成小孩子的神探", start: 2, end: 3 },
      { no: 3, title: "失去声援的大侦探", start: 4, end: 5 },
    ]
  },
  {
    id: 4,
    title: "间谍过家家",
    author: "远藤达哉",
    tags: ["搞笑", "家庭", "间谍"],
    isFree: false,
    cover: "images/间谍过家家.png",
    pages: ["images/间谍过家家.png","images/间谍过家家1.png"],
    desc: "干练间谍〈黄昏〉奉命组成「家庭」，以便潜入名校。然而他所找到的「女儿」是会读心的超能力者！ 「妻子」是暗杀者？互相隐瞒真实身份的临时家庭，挺身对抗考试与世界危机的痛快家庭喜剧！",
    updateTime: "2025-2-7",
    latestChapter: 3,
    rating: 9.3,
    chapters: [
      { no: 1, title: "MISSION1", start: 0, end: 1 },
      { no: 2, title: "MISSION2", start: 2, end: 3 },
      { no: 3, title: "MISSION3", start: 4, end: 5 },
    ]
  }
];

const collections = [
  { id: 1, title: "动作精选", comics: [1, 4] },
  { id: 2, title: "奇幻必看", comics: [2] }
];

module.exports = { initialComics, collections };