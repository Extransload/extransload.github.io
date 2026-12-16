// Everything the About trail says. The page renders it as plain HTML (what search engines,
// screen readers and no-WebGL browsers read); the 3D scene reads the same markup back.
import { works } from './work-archive';

export interface TrailPhoto {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** CSS object-position, when the subject is not centred. */
  position?: string;
}

export interface TrailPlace {
  /** A building photo sits inside "이곳은"; photos of people follow the story they illustrate. */
  photos?: {
    kind: 'building' | 'people';
    items: TrailPhoto[];
    caption?: string;
    credit?: { label: string; href: string };
  };
  /** Inline HTML (may hold a link). */
  address: string;
  facts: string[];
  source: { label: string; href: string };
  /** The search term both map services are opened with. */
  mapQuery: string;
}

export interface TrailStop {
  /** The short date painted on the signpost and the rail. */
  when: string;
  /** The exact dates, shown on the detail card when they differ. */
  whenFull?: string;
  title: string;
  /** A tag such as "지금" shown before the date. */
  tag?: string;
  /** Paragraphs as inline HTML. */
  story: string[];
  place?: TrailPlace;
}

export interface NowItem {
  area: 'tools' | 'way' | 'tent' | 'contact';
  /** The label floating over the clearing's object. */
  chip: string;
  kicker: string;
  title: string;
}

/** A link to one of the works, failing the build if the slug ever goes missing. */
function work(slug: string) {
  const project = works.find((item) => item.slug === slug);
  if (!project) throw new Error(`About links to a missing work: ${slug}`);
  return `<a href="/works/${project.slug}/">${project.title}</a>`;
}

export const MOTTO = '끝까지 가면 내가 다 이겨.';

export const trailStops: TrailStop[] = [
  {
    when: '2012 – 2015',
    title: '인천상정고등학교',
    story: [
      '사람들 앞에서 말하는 게 무서운 소심한 성격이었다. 그걸 깨고 싶어서 2학년 때 반장 선거에 나가 반장이 됐다. 처음엔 목소리가 떨렸지만 계속 앞에 서다 보니 익숙해졌다.',
      '매달 첫날 아침 반 친구들 생일 이벤트를 열고, 학급비로 독서 코너를 만들었다.',
    ],
    place: {
      photos: {
        kind: 'building',
        items: [
          {
            src: '/images/about/sangjeong.webp',
            alt: '인천상정고등학교 본관과 운동장',
            width: 1456,
            height: 882,
            position: '50% 40%',
          },
        ],
        credit: { label: '인천상정고등학교 홈페이지', href: 'https://incheonsangjeong.icehs.kr/' },
      },
      address: '인천광역시 부평구 경원대로 1109 (십정동)',
      facts: ['2009년에 개교한 공립 고등학교', '2013년부터 자율형 공립고로 운영'],
      source: {
        label: '위키백과 ‘인천상정고등학교’',
        href: 'https://ko.wikipedia.org/wiki/%EC%9D%B8%EC%B2%9C%EC%83%81%EC%A0%95%EA%B3%A0%EB%93%B1%ED%95%99%EA%B5%90',
      },
      mapQuery: '인천상정고등학교',
    },
  },
  {
    when: '2017 – 2023',
    title: '인천대학교 컴퓨터공학과',
    story: [
      '컴퓨터공학을 전공하며 여러 프로그래밍 언어를 포함한 전공 지식을 배웠다. 머신러닝으로 AI 브레인스토밍 앱을 만들어 봤는데, 발표용까지만 만들고 실제 운영까지는 가지 못했다.',
      '군대를 전역하자마자 복학했지만, 코로나로 수업이 비대면이 되면서 2, 3학년은 학교에 갈 일이 없었다. 4학년부터는 학부연구생으로 연구실에 들어갔고, 대학원 학과사무실에서 근로도 했다.',
    ],
    place: {
      photos: {
        kind: 'building',
        items: [{ src: '/images/about/inu.webp', alt: '인천대학교 송도캠퍼스 건물', width: 590, height: 400 }],
        credit: { label: '인천대학교 홈페이지', href: 'https://www.inu.ac.kr/inu/717/subview.do' },
      },
      address: '송도캠퍼스 · 인천광역시 연수구 아카데미로 119',
      facts: ['1979년 인천공과대학으로 개교', '2009년 도화동에서 송도캠퍼스로 이전', '2013년 국립대학법인으로 전환'],
      source: {
        label: '위키백과 ‘인천대학교’',
        href: 'https://ko.wikipedia.org/wiki/%EC%9D%B8%EC%B2%9C%EB%8C%80%ED%95%99%EA%B5%90',
      },
      mapQuery: '인천대학교 송도캠퍼스',
    },
  },
  {
    when: '2018 – 2020',
    whenFull: '2018.06.11 – 2020.02.01',
    title: '17사단 공병대대 · 영선반 공사행정병',
    story: [
      '영선반에서 공사행정병으로 근무했다. 부대 안팎의 보수공사 행정을 맡았는데, 외부 업체에 맡기는 도급 공사와 부대가 직접 하는 직영 공사를 모두 다뤘다.',
      '처음 해 보는 일이라 밤에 따로 공부하며 익혔고, 부대에서 보수공사 행정을 할 수 있는 병사는 나 하나뿐이었다.',
    ],
  },
  {
    when: '2023',
    title: '삼성 청년 SW 아카데미(SSAFY) 9기 · 서울캠퍼스',
    story: [
      '취업을 위해 Java 백엔드 개발자의 길을 걷겠다고 Java Spring을 배웠다. 팀 프로젝트는 모두 풀스택 자리에서 설계·인프라·핵심 기능을 맡았다.',
      `${work('degureure')}(1:1 웃음 참기 화상 대결)와 ${work('danchu')}(뉴스 단어 추측 게임)를 만들었다. 프론트엔드 팀원이 빠졌을 때는 대신 화면을 완성했다.`,
    ],
    place: {
      photos: {
        kind: 'people',
        items: [
          { src: '/images/about/ssafy-team.webp', alt: 'SSAFY 팀원들과 찍은 사진', width: 1400, height: 933 },
          { src: '/images/about/ssafy-class.webp', alt: 'SSAFY 반 동기들과 찍은 단체 사진', width: 1400, height: 933 },
        ],
        caption: 'SSAFY에서 함께한 사람들',
      },
      address: '서울 캠퍼스(멀티캠퍼스 역삼) · 서울시 강남구 테헤란로 212',
      facts: ['SSAFY 캠퍼스는 서울·대전·광주·구미·부울경 5곳', '지금 이름은 ‘삼성청년SW·AI아카데미’'],
      source: {
        label: 'SSAFY 공식 사이트 ‘캠퍼스 소개’',
        href: 'https://www.ssafy.com/ksp/servlet/swp.content.controller.SwpContentServlet?p_content_cd=C0201&p_menu_cd=M0201&p_process=select-content-view',
      },
      mapQuery: '멀티캠퍼스 역삼',
    },
  },
  {
    when: '2023.09',
    title: '친구 결혼식 사회',
    story: ['친구 결혼식에서 사회를 봤다. 이런 자리에 서 본 건 처음이었다.'],
  },
  {
    when: '2023.12 – 현재',
    title: '리서치팩토리(Research Factory) 프로그램팀 주임',
    tag: '지금',
    story: [
      '프로그램팀 주임으로 일하고 있다.',
      '논문의 참고문헌을 검증하고 형식을 바꾸는 <a href="https://citewell.org" target="_blank" rel="noopener">CiteWell</a>을 풀스택으로 만들고 있다.',
      '저널마다 다른 논문 구조·스타일을 자동으로 바꾸는 논문 변환 프로그램(Manuscript Converter)도 만들었다.',
    ],
    place: {
      address: '<a href="https://www.rfactory.kr/">리서치팩토리 주식회사</a> · 인천광역시 부평구 부평대로 293 (청천동)',
      facts: ['2023년 팁스(TIPS) 프로그램 선정'],
      source: { label: '리서치팩토리 회사 소개', href: 'https://www.rfactory.kr/service/company.php' },
      mapQuery: '인천 부평구 부평대로 293',
    },
  },
];

/** 나라는 사람: the clearing's objects, in the order the scene builds them (작업대, 게시판, 텐트, 우체통). */
export const nowItems = {
  tools: {
    area: 'tools',
    chip: '만들고 싶던 도구',
    kicker: '요즘 · 작업대',
    title: '만들고 싶던 도구',
    text: `AI가 똑똑해져서, 예전부터 만들고 싶던 도구를 직접 만들고 있다. 브라우저에서 쓰는 DB 툴 ${work('tablepeek')}, Notion 같은 편집기를 가진 메모 앱 ${work('notepane')}.`,
  },
  way: {
    area: 'way',
    chip: '원래 이런 사람 · 일하는 방식',
    kicker: '원래 이런 사람 · 게시판',
    title: '일하는 방식',
    paragraphs: [
      '나는 물건을 사도 설명서를 잘 안 읽는다. 일단 직접 만져 보고, 틀려 보면서 "아, 이거구나" 하고 안다. 시간도 더 걸리고 실수도 많다. 그래도 그 덕분에 처음 보는 것도 어떻게 돌아가는지 남들보다 빨리 감이 온다.',
      '그래서 나는 직관적인 걸 좋아한다. 글을 읽어야만 알 수 있는 건 누구나 만들 수 있다.',
    ],
    point: '중요한 건 설명 없이도 딱 보면 아는 것이다.',
  },
  tent: {
    area: 'tent',
    chip: '취미 · 오토캠핑',
    kicker: '취미 · 텐트와 모닥불',
    title: '오토캠핑',
    text: '좋아하는 것: 오토캠핑.',
  },
  contact: {
    area: 'contact',
    chip: '연락',
    kicker: '우체통',
    title: '연락',
    links: [
      { label: 'GitHub', text: 'github.com/Extransload', href: 'https://github.com/Extransload' },
      { label: '이메일', text: 'danger121@naver.com', href: 'mailto:danger121@naver.com' },
    ],
  },
} as const satisfies Record<NowItem['area'], NowItem & Record<string, unknown>>;

export const mapLinks = (query: string) => ({
  naver: `https://map.naver.com/p/search/${query}`,
  kakao: `https://map.kakao.com/?q=${query}`,
});
