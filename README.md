# 협곡 질주 (Canyon Rush)

`index.html`을 브라우저에서 열면 실행됩니다. 빌드 과정은 없습니다.

## 어디를 고치면 되나

| 하고 싶은 일 | 파일 |
|---|---|
| 난이도, 제한 시간, 속도, 피해량, 급류 위치 | `js/config.js` |
| 한국어·영어 문구 | `js/i18n.js` |
| 강의 굽이, 폭, 높이 | `js/track.js` |
| 바위·통나무·링 배치, 벽과 식생 | `js/world.js`, `js/terrain.js` |
| 조작감과 충돌 | `js/physics.js` |
| 라이벌의 실력 | `js/rival.js`, `js/autopilot.js` |
| 관문, 실패, 완주, 등급, 엔딩 진행 | `js/race.js` |
| 엔딩의 바다와 절벽 | `js/lagoon.js` |
| 카메라 | `js/camera.js` |
| 조명, 안개, 분위기 | `js/stage.js` |
| 물보라 / 후처리 / 불꽃놀이 | `js/spray.js`, `js/fx.js` / `js/postfx.js` / `js/fireworks.js` |
| 물·벽·잎의 셰이더 | `js/shaders.js` |
| 효과음 / 음악 | `js/audio.js` / `js/music.js` |
| 화면 글자와 메뉴 / 모양 | `js/ui.js` / `css/style.css` |

## 알아 둘 점

- 파일은 `index.html`에 적힌 순서대로 읽힙니다. 뒤 파일이 앞 파일의 모듈을 쓰므로 순서를 지켜야 합니다.
- 위치는 `s`(출발선부터의 거리, m)와 `lat`(강 중심에서 옆으로 벗어난 거리, m)로 다룹니다.
- 물결 식은 `track.js`의 `wave()`와 `shaders.js`의 `wave()`가 같아야 합니다. 한쪽만 바꾸면 보트가 물 위에 뜨지 않습니다.
- 주소 끝에 `#debug`를 붙이면 콘솔에서 `canyonDebug`로 상태를 볼 수 있습니다.
