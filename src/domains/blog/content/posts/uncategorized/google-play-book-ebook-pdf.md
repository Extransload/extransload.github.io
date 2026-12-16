---
title: "Google Play Book의 eBook을 pdf로 변환하기"
description: "Google Play Books의 ACSM·EPUB 전자책을 PDF로 변환하는 과정과 파일 형식을 정리"
pubDate: 2023-07-13T00:47:21.000Z
category: "uncategorized"
tags: []
slug: "google-play-book-ebook-pdf"
draft: false
---
**이 글로 인해서 생성된 pdf를 무단으로 배포하는 것은 개인의 책임임을 알립니다.**

## eBook 파일 다운 받기

eBook을 PDF로 추출하고 사용하기 위해서는 eBook 파일을 ACSM용 EPUB 파일 또는 PDF파일로 받을 수 있어야 합니다.

> EPUB란?
> eBook 파일은 대부분 EPUB 파일로 제공됩니다.
> EPUB는 전자책 등 전자출판물의 오픈 표준 형식입니다. 데스크탑, 노트북, 태블릿, 모바일 등 여러 디바이스에서 각자 화면의 크기에 맞게 재배치 되도록 하는 웹 기술입니다.

그리고 다운 받은 EPUB(혹은 pdf) 파일은 ACSM확장자여야 합니다.

> ACSM이란 Adobe Content Server Message의 약자로, Adobe Digital Editions 혹은 이와 유사한 프로그램에서 사용됩니다.
> ACSM파일을 열면 해당 서버에서 eBook 파일을 다운로드하고 열어볼 수 있게 해주는데, 보통 DRM이 걸려있어 볼 수 없습니다.

**그래서 우리는ACSM 확장자의 EPUB 파일 또는 PDF 파일을 받고, DRM을 제거하는 것이 목표입니다.**

제가 여러 방법을 시도했지만... 구글 플레이 북에서만 가능했기 때문에 구글 플레이 북 기준으로 설명을 드리도록 하겠습니다.

먼저 구글 플레이 북에서 자기가 원하는 책을 구매합니다.

그 다음 내 라이브러리에 가서 아래 그림과 같이 책 오른쪽 하단의 메뉴를 누르고 내보내기 버튼을 누르면 파일 다운이 가능합니다.

![](/images/posts/google-play-book-ebook-pdf/bef16b237bb65620407d.webp)

파일이름\_EPUB.ACSM 파일이 다운이 될 텐데, 이 파일을 Adobe에서 제공하는 프로그램으로 PDF로 변환할 수 있습니다.

## Tool 다운 받기

이제 pdf파일로 변환하는 프로그램과 pdf 파일에 걸려있는 DRM을 제거할 tool을 다운받아야합니다.

drm removal tool은 굉장히 여러가지 있는데, 저는 개인적으로는 epubor를 추천드립니다.

### 1. Adobe Digital Editions Download

[ADOBE DIGITAL EDITIONS Download  Adobe Digital Editions 4.5.11 Installers Locate your preferred platform and click on it to download the installer. Then run the installer on your machine to install Adobe Digital Editions. For information on the Adobe Digital Editions' privacy policy, see  www.adobe.com](https://www.adobe.com/kr/solutions/ebook/digital-editions/download.html)

위 링크를 따라가면 아래와 같은 화면이 보일 텐데 자신의 OS에 맞게 다운로드해줍니다.

![](/images/posts/google-play-book-ebook-pdf/ca940dc24d3b932eebc6.webp)

다운 받고 실행시켜보면 아래와 같은 화면을 볼 수 있습니다.

![](/images/posts/google-play-book-ebook-pdf/2069baccc59358dea246.webp)

![](/images/posts/google-play-book-ebook-pdf/c1a0623e817b8ee3a463.webp)

만약 컴퓨터를 승인하라고 나온다면 왼쪽 하단에 'ID 없이 컴퓨터를 승인하고싶습니다' 체크를 해주세요.

그 다음, 다운 받은 ACSM 파일을 드래그해서 올려놓으면 아래와 같이 등록됩니다.

![](/images/posts/google-play-book-ebook-pdf/15cd941828e50346e7f9.webp)

![](/images/posts/google-play-book-ebook-pdf/b0b8b2139aa6f291a462.webp)

만약 이런 E\_GOOGLE\_DEVICE\_LIMIT\_REACHED라는 에러가 뜬다면 adobe 계정으로 컴퓨터를 승인해서 뜬 것이니, 승인을 지워주시기 바랍니다.지금 까지 과정으로 ACSM 확장자로 된 ebook 파일을 읽을 수 있습니다.

파일 경로는 추가된 항목의 우클릭을 하고 항목 정보를 누르면 볼 수 있습니다.

![](/images/posts/google-play-book-ebook-pdf/85b5ff1728825182ebcd.webp)

근데 이 경로를 따라 추출된 파일을 열면 아무것도 뜨지 않는데요. DRM이 걸려있기 때문입니다.

그럼 이제 DRM을 제거해보겠습니다.

### 2. DRM remove Tool Download

[https://www.ebook-converter.com/epub-drm-removal.htm](https://www.ebook-converter.com/epub-drm-removal.htm)

[ePub DRM Removal - Remove Adobe ebook DRM Protection  ePub DRM Removal quickly and easily remove Adobe ebook ADEPT DRM protection. it supports ePub/PDF drm ebook that was opened in Adobe digital editions, create new nodrm file without DRM limitation. user can view ePub ebook on iPad, Sony Reader or other devi  www.ebook-converter.com](https://www.ebook-converter.com/epub-drm-removal.htm)

저는 이 tool을 사용하도록 하겠습니다.

다운 받으시면

다음과 같은 화면이 뜨는데요.

![](/images/posts/google-play-book-ebook-pdf/9257628c8513946824b1.webp)

무료로 5번 까지는 해주기 때문에, Continue를 누르면 됩니다.

전 2번 남았네요

![](/images/posts/google-play-book-ebook-pdf/6cf53603547dddc9ca16.webp)

그럼 이 화면으로 나오는데, 여기에 방금 추출한 파일을 드래그 한 뒤 Remove DRM을 누르면

file convert가 완료됐다는 알림창이 뜨며 경로를 알려줍니다.

그 경로를 들어가보면 DRM이 제거된 PDF를 볼 수 있습니다.
