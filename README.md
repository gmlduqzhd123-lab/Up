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

`node tests/ux-browser-check.mjs`로 조회 조건 전달, 통합검색, 계산 오류와 기간 검산, 페이지 공유, A4 요약, 모바일 영상 제목과 오프라인 조회를 검사합니다. 같은 `TEST_URL`과 브라우저 설정을 사용합니다.

## 교원 인사이동 자료 갱신

전보 규정과 시·군별 월배점은 `docs/data/transfers.json`에, 학교별 인사 급지·지정 자료는 `docs/data/transfer-schools.json`에 있습니다. 학교 자료는 학교 검색을 열거나 통합검색에 검색어를 넣을 때 내려받습니다. 화면에 안내하는 자료 범위와 판본의 시행일은 JSON에서 관리합니다.

교육지원청 관내 전보는 `localRules`에 날짜·직종별 급지·배점과 공고 근거를 기록합니다. `lookup`을 지정한 직종의 학교는 같은 기준에서 학교 검색에 연결됩니다. 전남 일람표의 급지 변동은 학교 레코드의 `gradeHistory`에 종전 급지와 변동표의 PDF 쪽수를 기록합니다.

여수 전보 계산기는 같은 `schoolTables`와 `rates`를 사용합니다. `calculator`에서 근무기간 환산, 경력점, 개정 전 급지와 특수 근무지의 근거를 관리합니다. 새 판본을 추가할 때는 개정 전후 급지표와 직종별 배점표의 시행일을 함께 대조합니다.

1. 새 PDF나 공고를 받으면 교육청·교육지원청의 게시 원문과 대조합니다. 지역, 학교급, 학년도, 게시일, 시행일과 적용 종료일을 기록합니다. 같은 학년도에 추가 개정 공고가 있으면 실제 적용 조항을 비교합니다.
2. 본문과 별표에서 읽어 낸 값은 PDF 페이지와 인쇄 쪽수를 확인합니다. 스캔이나 병합된 표는 실제 페이지를 렌더링해 급지, 배점, 각주, 분교·폐교 표기를 대조합니다. 공개 링크로 안내할 수 있는 자료는 `sources`에 기관과 원문 위치를 등록합니다.
3. 시·군 배점 판본은 `gradeEditions`에, 학교별 자료는 `sets`에 판본 ID와 원문 ID를 붙여 기록합니다. 누적 가산점 기준과 날짜·대상은 해당 자료에 반영합니다. 학교별 기록에는 원문 PDF 페이지(1부터 시작)를 기입합니다. 과거 판본과 지정 이력은 보존하고, 효력이 끝난 기준은 `until`에 **다음 기준이 시작되는 날**을 넣습니다. 담당 교육청의 실제 학교별 지정이 확인되면 해당 학년도 데이터로 추가할 수 있습니다.
4. 원문에서 옮긴 데이터를 작업 파일에 저장한 뒤, 아래 변경표에서 시행일·급지·월배점·배정 비율을 검수합니다. 변경 전후의 출처와 쪽수를 대조합니다. 시행일 근거가 따로 있으면 `effectiveReference`에 출처 ID·쪽수를, 종료 경계 근거가 있으면 `untilReference`에 출처 ID·쪽수를 기록합니다. 원문에 등록된 공고번호는 출처의 `noticeNo`에 추가합니다.
5. `node --test tests/model.test.mjs tests/transfer-data.test.mjs`로 링크·판본·검색을 검사합니다. 학교 검색으로 대표 학교와 변경된 급지를 직접 확인하고, ZIP이나 개인 문서, 개인 인사발령 명단 등은 공개 저장소에 커밋하지 않습니다.

작업 파일과 현재 커밋을 대조해 배포 전에 열어볼 HTML을 만듭니다. 배포된 커밋을 따로 지정하려면 `--base origin/main`을 추가합니다.

```sh
node scripts/preview-transfer-changes.mjs --output ../transfer-review.html
```

기존 2027학년도 판본을 직전 학년도와 비교하는 명령입니다.

```sh
node scripts/preview-transfer-changes.mjs --edition jne-school-2027 --edition jne-2027 --output ../transfer-review-2027.html
```

## 표지 이미지

`docs/assets/guidebook.webp`는 기본 ImageGen 도구로 생성한 이미지를 웹용으로 인코딩한 파일입니다. 생성에 사용한 프롬프트는 다음과 같습니다.

```text
Use case: photorealistic-natural. Create a sophisticated editorial still-life photograph, landscape 3:2, for the right-hand hero of a Korean elementary teacher career reference app. An open ivory reference book resting diagonally on two forest-green hardbacks, a slim brushed brass pen, and a few simple sage index tabs, on one continuous pale celadon studio backdrop. Three-quarter slightly elevated camera, soft northern window light from upper left, tactile paper and linen covers, moderately crisp, refined calm magazine styling. Center the complete object grouping with ample clean pale green breathing room on every edge, wide enough for flexible desktop and mobile cropping. Main colors mint, sage, deep evergreen, subtle cream and brass. Pages have only faint, indistinct print texture. No readable text, no lettering, no logo, no people, no collage, no ornaments or additional objects.
```
