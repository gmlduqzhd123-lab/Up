# 초등승진 대백과

신규·저경력 공립 초등교사를 위한 승진 길잡이입니다. 승진 과정, 지역별 공식 자료, 가상 점수 체험, 교육전문직 전직 안내와 참조영상을 제공합니다.

- [공개 웹앱](https://gmlduqzhd123-lab.github.io/Up/)
- 전국 17개 권역의 공식 자료를 안내하고 전남·광주에 대해 날짜별 상세 해설을 제공합니다.
- 가상 표본으로 평정점을 계산할 수 있습니다. 참조영상에서 주제를 고르거나 제목과 채널을 검색하고, 영상 카드를 눌러 같은 페이지에서 재생할 수 있습니다.

## 게시와 자료 관리

GitHub Pages의 배포 원본은 `main` 브랜치의 `/docs`입니다. HTML·CSS·JavaScript와 JSON 파일을 그대로 게시합니다.

- `docs/data/guides.json`에서 길잡이와 용어를 관리합니다.
- `docs/data/regions.json`에서 권역과 공식 자료의 연결을 관리합니다.
- `docs/data/rules.json`의 `from`은 적용 시작일, `until`은 적용 종료일 다음 날입니다. 적용 기준 날짜는 `basis`에 기록하고, 실적의 별도 요건은 `condition`에 기록합니다. 원문 간 표기가 엇갈리는 자료는 `status`를 `verify`로 기록합니다.
- `docs/data/sources.json`에는 발행기관, 원문 URL, 조문 또는 쪽수와 확인일을 기록합니다. 개정 시 새 판본과 날짜 경계 검증을 함께 갱신합니다.
- `docs/data/professional.json`에서 교육전문직 전직 안내와 17개 권역의 공고·전형기준·공식 게시처를 관리합니다. 법정 자격과 회차별 지원 조건을 구분해 검토합니다.
- `docs/data/videos.json`에 고유한 YouTube 영상 ID, 채널, 주제, 관련 내용과 링크 확인일을 기록합니다. 교원 승진·평정 해설과 자격연수, 연구실적, 가산점 관련 실무 자료를 확인하고 낮은 관련도나 중복 영상은 제외합니다.

## 로컬 확인

저장소 루트에서 다음 명령으로 브라우저에서 페이지를 확인하고 모델 검증을 실행할 수 있습니다.

```text
python -m http.server 4173 --bind 127.0.0.1 --directory docs
node --test tests/model.test.mjs
```

`tests/browser-check.mjs`는 Playwright Core를 사용합니다. `PLAYWRIGHT_MODULE`에 설치된 `playwright-core/index.mjs` 경로, `CHROME_PATH`에 사용할 Chromium 계열 브라우저 실행 파일 경로를 지정할 수 있습니다. `TEST_URL`의 기본값은 로컬 미리보기입니다. 공개 주소를 지정하면 배포 결과를 같은 동선으로 검사합니다. `AXE_MODULE`에 `axe-core/axe.min.js` 경로를, `SCREENSHOT_DIR`에 저장 폴더를 지정하면 접근성 자동 검사와 화면 캡처를 추가합니다.

## 표지 이미지

`docs/assets/guidebook.webp`는 기본 ImageGen 도구로 생성한 이미지를 웹용으로 인코딩한 파일입니다. 생성에 사용한 프롬프트는 다음과 같습니다.

```text
Use case: photorealistic-natural. Create a sophisticated editorial still-life photograph, landscape 3:2, for the right-hand hero of a Korean elementary teacher career reference app. An open ivory reference book resting diagonally on two forest-green hardbacks, a slim brushed brass pen, and a few simple sage index tabs, on one continuous pale celadon studio backdrop. Three-quarter slightly elevated camera, soft northern window light from upper left, tactile paper and linen covers, moderately crisp, refined calm magazine styling. Center the complete object grouping with ample clean pale green breathing room on every edge, wide enough for flexible desktop and mobile cropping. Main colors mint, sage, deep evergreen, subtle cream and brass. Pages have only faint, indistinct print texture. No readable text, no lettering, no logo, no people, no collage, no ornaments or additional objects.
```
