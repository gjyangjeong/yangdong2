/**
 * script.js - GitHub Pages Client Logic
 */

// ★★★ 여기에 아까 복사한 GAS 웹 앱 URL을 붙여넣으세요! ★★★
const GAS_API_URL = "https://script.google.com/macros/s/AKfycbwL7jojqQoeOyH9uWxJILPdY3Dadkq_DsaIOw-MlF2Gjsvk9c5vMU3NxuBFKyQNaD8/exec";

/**
 * [핵심] GAS 서버와 통신하는 함수 (fetch 사용)
 * google.script.run 대신 이 함수가 사용됩니다.
 */
function callApi(actionName, params = {}) {
    // 로딩 커서 표시
    document.body.style.cursor = 'wait';

    // 요청 보낼 데이터 준비 (action 이름 + 파라미터들)
    const payload = {
        action: actionName,
        ...params
    };

    // fetch API로 POST 요청 전송
    return fetch(GAS_API_URL, {
        method: "POST",
        body: JSON.stringify(payload) // 데이터를 문자열로 변환 전송
    })
    .then(response => response.json()) // 응답을 JSON으로 변환
    .then(data => {
        document.body.style.cursor = 'default';

        // 압축 데이터 처리 (기존 로직 호환)
        if (data && data.compressed && data.data) {
            try {
                const decompressed = decompressData(data.data);
                // 원본 객체 병합
                const finalData = { ...decompressed, ...data };
                delete finalData.compressed;
                delete finalData.data;
                return finalData;
            } catch (e) {
                console.error("압축 해제 실패:", e);
                throw new Error("데이터 압축 해제 오류");
            }
        }

        // 에러 처리
        if (data && data.error) {
            throw new Error(data.error);
        }
        
        return data;
    })
    .catch(error => {
        document.body.style.cursor = 'default';
        console.error("API Error:", error);
        // 사용자에게 알림 (기존 showCustomAlert 함수 활용)
        if (typeof showCustomAlert === 'function') {
            showCustomAlert("서버 통신 오류: " + error.message);
        } else {
            alert("서버 통신 오류: " + error.message);
        }
        throw error;
    });
}

// [압축 해제 함수 유지]
function decompressData(base64String) {
    if (typeof pako === 'undefined') {
        throw new Error("pako 라이브러리 로드 실패");
    }
    const strData = atob(base64String);
    const charData = strData.split('').map(x => x.charCodeAt(0));
    const binData = new Uint8Array(charData);
    const data = pako.ungzip(binData, { to: 'string' });
    return JSON.parse(data);
}


// [javascript.html] 최상단 변수 선언부
  var currentUser = null;       // 사용자 로그인 정보 저장 (핵심)
  var isAdminLoggedIn = false;  // 관리자 로그인 여부
  var currentAdminPw = null;    // [추가] 관리자 비밀번호 임시 저장용
  var globalData = {};          // 전체 데이터 저장
  var currentEditType = "";     // 현재 수정 중인 항목
  var currentMonthlyViewDate = new Date();
  var currentCalendarViewDate = new Date();
  var currentWeeklyStartDate = new Date(); // 주간 일정의 시작 기준일(월요일)
  var lastClientUpdateTime = "0"; // 내 브라우저가 알고 있는 마지막 데이터 시간
// [1] 메뉴 실행 전담 함수 (중앙 통제소)
function runMenuAction(type) {
  currentEditType = type;

  // 1. 메인 화면 및 관리 기능
  if (type === '일과운영') openOpModal();
  else if (type === '보결') openSubManageModal();
  else if (type === '결재라인/위임전결') openApprovalModal();
  else if (type === '기타안내사항') openOtherModal();
  else if (type === '일과시간표') openTimeTableEditor();
  
  // 2. 에디터/관리 항목
  else if (type === '각종링크') openLinkManager();
  else if (type === '월중행사') openMonthlyEditModal();
  else if (type === '학생현황') openStudentStatusEditor();
  
  // 3. 부서 자료 관리 (통합됨)
  else if (type.startsWith('dept_manage_')) {
      var deptNum = type.split('_')[2]; // 'dept_manage_0' -> '0' 추출
      openDeptLinkModal(deptNum);
  }
  
  // 4. 그 외 일반 입력 폼
  else {
      openGeneralInputForm(type);
  }
}


// [추가] 클라이언트 측 압축 해제 함수 (pako 라이브러리 필요)
function decompressData(base64String) {
    if (typeof pako === 'undefined') {
        throw new Error("pako 라이브러리가 로드되지 않았습니다. index.html에 CDN을 추가하세요.");
    }
    // 1. Base64 Decoding
    const strData = atob(base64String);
    const charData = strData.split('').map(function(x){return x.charCodeAt(0);});
    const binData = new Uint8Array(charData);
    
    // 2. Gunzip (Pako)
    const data = pako.ungzip(binData, { to: 'string' });
    
    // 3. JSON Parsing
    return JSON.parse(data);
}


// ==========================================
// [1] 전역 변수 및 초기화
// ==========================================
var globalData = {};
var currentOffset = 0;
var isAdminLoggedIn = false;
var currentUser = null; 
var pendingConfirmAction = null;
var isEditMode = false;
var currentEditType = null; 
var currentEditMonth = new Date();
var currentCalendarDate = new Date();
 
// 에디터 링크 삽입 시 커서 위치 저장용 변수
var savedRange = null;

// 월별 시즌 테마 적용 함수
function applySeasonalTheme() {
  var month = new Date().getMonth() + 1; // 1월=1, 12월=12
  var root = document.documentElement.style;
  var theme = {};

  if (month >= 3 && month <= 5) {
    // [봄] 핑크/피치 파스텔
    // Primary: 따뜻한 핑크, BG: 피치->화이트 그라데이션
    theme = { 
        primary: '#FF80AB', 
        primaryLight: '#FFCDD2',
        bgGradient: 'linear-gradient(135deg, #FF9A9E 0%, #FECFEF 99%, #FECFEF 100%)', 
        textColor: '#880E4F' 
    };
  } else if (month >= 6 && month <= 8) {
    // [여름] 시원한 블루/민트 파스텔
    // Primary: 밝은 파랑, BG: 하늘색->민트
    theme = { 
        primary: '#42A5F5', 
        primaryLight: '#90CAF9',
        bgGradient: 'linear-gradient(120deg, #89f7fe 0%, #66a6ff 100%)', 
        textColor: '#01579B' 
    };
  } else if (month >= 9 && month <= 11) {
    // [가을] 베이지/오렌지 파스텔
    // Primary: 차분한 오렌지, BG: 크림->살구
    theme = { 
        primary: '#FFB74D', 
        primaryLight: '#FFE0B2',
        bgGradient: 'linear-gradient(to right, #fa709a 0%, #fee140 100%)', 
        textColor: '#BF360C' 
    };
  } else {
    // [겨울] 퍼플/블루 파스텔 (첨부한 이미지 느낌)
    // Primary: 보라색, BG: 연보라->하늘색 그라데이션
    theme = { 
        primary: '#7C4DFF', // 강조색 (보라)
        primaryLight: '#B388FF', 
        bgGradient: 'linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)', // 파스텔 퍼플 -> 블루
        textColor: '#4A148C' 
    };
  }

  // CSS 변수 덮어쓰기
  root.setProperty('--primary-color', theme.primary);
  root.setProperty('--primary-light', theme.primaryLight);
  root.setProperty('--bg-gradient', theme.bgGradient);
  
  // 텍스트 색상은 너무 연하면 가독성이 떨어지므로 기본값(#333)을 유지하되, 헤더 등에 포인트로 사용
  // root.setProperty('--text-color', theme.textColor); // 필요 시 주석 해제하여 글자색도 변경
}

window.alert = function(msg) { showCustomAlert(msg); };
function showCustomAlert(msg) { 
  var el = document.getElementById('custom-alert-msg'); 
  var overlay = document.getElementById('custom-alert-overlay'); 
  if(el && overlay) { 
      el.innerHTML = msg; // [수정] innerText -> innerHTML (이제 <br> 태그가 먹힙니다)
      overlay.classList.remove('hidden'); 
  } 
}
// [javascript.html] [추가] 자동으로 닫히는 알림창 함수
function showAutoCloseAlert(msg) {
  // 1. 알림창 띄우기
  showCustomAlert(msg);
  
  // 2. 알림창 내부의 [확인] 버튼 숨기기 (자동으로 닫히니까 필요 없음)
  var btn = document.querySelector('.custom-alert-box button');
  if(btn) btn.style.display = 'none';

  // 3. 1.5초 뒤에 자동으로 닫기
  setTimeout(function() {
    closeCustomAlert();
    // 닫힌 후에는 다음 알림을 위해 [확인] 버튼을 다시 보이게 복구
    if(btn) btn.style.display = 'inline-block';
  }, 1500);
}
function closeCustomAlert() { document.getElementById('custom-alert-overlay').classList.add('hidden'); }
function showCustomConfirm(msg, callback) { var el = document.getElementById('custom-confirm-msg'); var overlay = document.getElementById('custom-confirm-overlay'); if(el && overlay) { el.innerText = msg; pendingConfirmAction = callback; overlay.classList.remove('hidden'); } }
function closeCustomConfirm() { document.getElementById('custom-confirm-overlay').classList.add('hidden'); pendingConfirmAction = null; }
function executeConfirm() { if (pendingConfirmAction) pendingConfirmAction(); closeCustomConfirm(); }
 
function getKoreanDateString(date) { var d = ['일','월','화','수','목','금','토']; return date.getFullYear() + '년 ' + (date.getMonth()+1) + '월 ' + date.getDate() + '일 (' + d[date.getDay()] + '요일)'; }
function getYmdString(date) { return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0'); }
 
function escapeQuote(str) {
    if (!str) return '';
    return String(str).replace(/'/g, "&apos;").replace(/"/g, "&quot;");
}

// [변경] window.onload - API 호출 방식 변경
window.onload = function() {
  showSkeletonUI();
  loadMainData();
  // [추가] 자동 갱신 루프 시작
  startAutoRefreshLoop();
};

// [변경] 데이터 로드 - API 호출 방식 변경
function loadMainData() { 
    // 1. 브라우저에 저장된 데이터가 있는지 먼저 확인
    var localData = loadFromLocalStorage();
    
    if (localData) {
        console.log("🚀 [속도향상] 브라우저 캐시로 즉시 로딩");
        // 저장된 날짜가 오늘과 다르면 캐시 무시 (선택사항, 여기서는 일단 보여주고 갱신)
        onDataLoaded(localData, true); // true = 캐시 데이터임
    }

    // 2. 서버에 최신 데이터 요청 (백그라운드에서 실행됨)
    // 캐시가 없었다면 사용자가 기다리고 있으므로 로딩 커서 표시
    if (!localData) document.body.style.cursor = 'wait';

    callApi('loadAllData')
    .then(function(data) {
        document.body.style.cursor = 'default';
        
        // 3. 서버에서 받은 최신 데이터를 브라우저에 저장 (다음 접속을 위해)
        saveToLocalStorage(data);
        
        // 4. 화면 다시 그리기 (최신 데이터로 갱신)
        onDataLoaded(data, false); // false = 서버 실시간 데이터임
    })
    .catch(function(err) { 
        document.body.style.cursor = 'default';
        if (!localData) showCustomAlert("데이터 로드 실패: " + err); 
    });
}

// [2] 브라우저 저장소(Local Storage) 저장 함수
function saveToLocalStorage(data) {
    try {
        // 데이터 양이 많을 수 있으므로 JSON 문자열로 변환하여 저장
        // (주의: 용량이 5MB를 넘으면 에러가 날 수 있으나, 텍스트 위주라 괜찮을 것입니다)
        var dataStr = JSON.stringify(data);
        localStorage.setItem("GAS_SCHOOL_SYSTEM_DATA", dataStr);
    } catch (e) {
        console.log("브라우저 저장 실패(용량 초과 등):", e);
    }
}

// [3] 브라우저 저장소 불러오기 함수
function loadFromLocalStorage() {
    try {
        var dataStr = localStorage.getItem("GAS_SCHOOL_SYSTEM_DATA");
        if (!dataStr) return null;
        return JSON.parse(dataStr);
    } catch (e) {
        return null;
    }
}

function onDataLoaded(data, isCache) {
  // [1] 시간 동기화 (기존 로직 유지)
    callApi('checkLastUpdate')
      .then(function(ts) {
          lastClientUpdateTime = ts;
          console.log("시간 동기화 완료:", ts);
      })
      .catch(function(e) {
          console.log("시간 동기화 실패(무시됨)");
      });

  // -----------------------------------------------------------
  // [수정] 여기가 핵심입니다! 상자(압축)를 뜯는 코드 추가
  // -----------------------------------------------------------
  if (data && data.compressed) {
      console.log("📦 압축 데이터 도착 -> 해제 중...");
      try {
          // pako 라이브러리를 이용해 압축 해제
          var decompressed = decompressData(data.data); 
          globalData = decompressed;

          // 날짜 정보 등 메타데이터가 별도로 왔다면 합쳐주기
          if (data.todayStr) globalData.todayStr = data.todayStr;
      } catch (e) {
          console.error("압축 해제 실패:", e);
          showCustomAlert("데이터 압축 해제 중 오류가 발생했습니다.");
          return;
      }
  } else {
      // 압축 안 된 일반 데이터일 경우 (그냥 사용)
      globalData = data;
  }
  // -----------------------------------------------------------

  if (isCache) {
      console.log("⚡ 화면 렌더링 (캐시 데이터)");
  } else {
      console.log("✅ 화면 렌더링 (서버 최신 데이터)");
      // 첫 로딩이 아닐 때만 토스트 띄우기
      if (document.querySelector('.day-card')) showToast("최신 데이터 동기화 완료");
  }

  // === 아래는 기존 렌더링 로직 그대로 ===

  // 관리자 권한 체크 및 사용자 목록 갱신
  if (isAdminLoggedIn && currentAdminPw) {
      callApi('getAdminUserList', {pw: currentAdminPw}).then(function(res) {
          if(res.users) {
              globalData.users = res.users;
              if(document.getElementById('tab-admin').classList.contains('active')) renderUserMngTable();
          }
      });
  }

  // 1. 시스템 이름 설정
  if(globalData.config && globalData.config['시스템이름']) {
    var sysName = globalData.config['시스템이름'];
    document.getElementById('system-name').innerText = sysName;
    document.title = sysName; 
    var adminInput = document.getElementById('admin-sys-name');
    if(adminInput) adminInput.value = sysName;
  }

  // 2. 오늘 날짜 및 헤더 설정
  if(globalData.todayStr) {
    var dateDisplay = document.getElementById('today-date-display');
    if(dateDisplay) dateDisplay.innerText = getKoreanDateString(new Date(globalData.todayStr));
    
    var dateInput = document.getElementById('op-edit-date');
    if(dateInput) dateInput.value = globalData.todayStr;

    var opDateEl = document.getElementById('today-op-simple-date');
    if(opDateEl) {
        var t = new Date(globalData.todayStr);
        var mon = t.getMonth() + 1;
        var date = t.getDate();
        var dayName = ['일','월','화','수','목','금','토'][t.getDay()];
        opDateEl.innerText = mon + "월 " + date + "일(" + dayName + ")";
    }
  }

  // 3. 학교 마크 표시
  if (globalData.config && globalData.config['학교마크']) {
      var logoImg = document.getElementById('header-school-logo');
      if(logoImg) {
        logoImg.src = globalData.config['학교마크'];
        logoImg.classList.remove('hidden');
      }
  } else {
      var logoImg = document.getElementById('header-school-logo');
      if(logoImg) logoImg.classList.add('hidden');
  }

  // [기능 1] 오늘 수업일수 계산
  renderTodaySchoolDaysCount();

  // [기능 2] 주간 일정
  if (globalData.todayStr) {
      var tParts = globalData.todayStr.split('-');
      var todayObj = new Date(tParts[0], tParts[1]-1, tParts[2]);
      
      var dayNum = todayObj.getDay(); 
      var offset = 0;
      if (dayNum === 0) offset = 1;      
      else if (dayNum === 6) offset = 2; 
      else offset = 1 - dayNum;          

      currentWeeklyStartDate = new Date(todayObj);
      currentWeeklyStartDate.setDate(todayObj.getDate() + offset);
      
      renderWeeklyPlan(); 
  }

  // [기능 3] 오늘의 일과운영
  var opContent = "등록된 내용이 없습니다.";
  if (globalData.todayStr && globalData.dailyData) {
      var todayRow = globalData.dailyData.find(function(r){ return r['날짜'] === globalData.todayStr; });
      if(todayRow && todayRow['일과운영']) {
           opContent = todayRow['일과운영'];
      }
  }
  var opDiv = document.getElementById('today-op-content');
  if(opDiv) opDiv.innerHTML = opContent.replace(/\n/g, '<br>');


  // [기능 4] 기타 안내사항 및 결재라인
  var otherDiv = document.getElementById('other-info-content'); 
  var appDiv = document.getElementById('approval-content');

  if (globalData.additionalData && globalData.additionalData.length > 0) {
      var otherItem = globalData.additionalData.find(function(r) { 
          var key = (r['종류'] || "").replace(/\s/g, "");
          return key === '기타안내사항' || key === '기타'; 
      });
      var otherContent = (otherItem && otherItem['내용']) ? otherItem['내용'] : "등록된 내용이 없습니다.";
      if(otherDiv) otherDiv.innerHTML = otherContent.replace(/\n/g, '<br>');

      var appItem = globalData.additionalData.find(function(r) { 
          var key = (r['종류'] || "").replace(/\s/g, "");
          return key === '전결규정' || key === '결재라인' || key === '위임전결'; 
      });
      var appContent = (appItem && appItem['내용']) ? appItem['내용'] : "등록된 내용이 없습니다.";
      if(appDiv) appDiv.innerHTML = appContent.replace(/\n/g, '<br>');
  } else {
      if(otherDiv) otherDiv.innerHTML = "<span style='color:#999;'>데이터가 없습니다.</span>";
      if(appDiv) appDiv.innerHTML = "<span style='color:#999;'>데이터가 없습니다.</span>";
  }

  renderSubstitute(); renderMonthly(); renderLinks();
  renderGeneralTable('student-status-table', globalData.studentStatus, ['학년','반','남','여','계','비고'], '학생현황');
  renderSchoolTab();
  renderTimeTable();
  renderCalendarTab();

  if(document.getElementById('tab-admin').classList.contains('active')) {
      if(isAdminLoggedIn) renderAdminView();
      else openAdminCheck();
  }
  
  if(!document.getElementById('substitute-manage-modal').classList.contains('hidden')) renderSubAdminTable();
  if(!document.getElementById('link-manage-modal').classList.contains('hidden')) renderLinkAdminTable();
  if(!document.getElementById('monthly-edit-modal').classList.contains('hidden')) renderMonthlyEditTable();
}


// 탭 전환 함수
function switchTab(tabId) {
  // 1. 관리자 탭
  if (tabId === 'tab-admin') { tryOpenAdminTab(); return; }
  
  // 2. [수정] 사용자 정보 탭 (로그인 창 뜨면 ID에 포커스)
  if (tabId === 'tab-user-info') {
      if (currentUser) { showTabContent(tabId); renderUserTab(); } 
      else {
          document.getElementById('modal-title').innerText = '사용자 로그인';
          document.getElementById('modal-action-type').value = 'user-tab-login';
          document.getElementById('input-id').style.display = 'block';
          document.getElementById('input-id').value = '';
          document.getElementById('input-pw').value = '';
          document.getElementById('modal-overlay').classList.remove('hidden');
          
          // [핵심] 0.1초 뒤에 아이디 입력칸으로 포커스 이동
          setTimeout(function() { document.getElementById('input-id').focus(); }, 100);
      }
      return;
  }
  
  // 3. 사이트/계정 탭 (스마트 포커싱 유지)
  if (tabId === 'tab-edu') {
      document.getElementById('modal-title').innerText = '사이트/계정 조회';
      document.getElementById('modal-action-type').value = 'site-access';
      
      var idInput = document.getElementById('input-id');
      idInput.style.display = 'block';
      
      if(currentUser) idInput.value = currentUser.name;
      else idInput.value = '';
      
      document.getElementById('input-pw').value = '';
      document.getElementById('modal-overlay').classList.remove('hidden');
      
      // 아이디가 있으면 비밀번호, 없으면 아이디에 포커스
      setTimeout(function() { 
          if (idInput.value && idInput.value.trim() !== "") {
              document.getElementById('input-pw').focus(); 
          } else {
              document.getElementById('input-id').focus(); 
          }
      }, 100);
      return;
  }
  
  // 4. 달력 탭
  if (tabId === 'tab-calendar') { renderCalendarTab(); }

  // 그 외 탭 전환
  showTabContent(tabId);
}

function showTabContent(tabId) {
  document.querySelectorAll('.tab-content').forEach(function(el) { el.classList.remove('active'); });
  document.querySelectorAll('.tab-btn').forEach(function(el) { el.classList.remove('active'); });
  document.getElementById(tabId).classList.add('active');
  var buttons = document.querySelectorAll('.tab-btn');
  buttons.forEach(function(btn) {
      if(btn.getAttribute('onclick').includes(tabId)) btn.classList.add('active');
  });
}

function tryOpenAdminTab() {
    if (isAdminLoggedIn) {
        document.querySelectorAll('.tab-content').forEach(function(el) { el.classList.remove('active'); });
        document.querySelectorAll('.tab-btn').forEach(function(el) { el.classList.remove('active'); });
        document.getElementById('tab-admin').classList.add('active');
        var adminBtn = document.querySelector('.admin-tab-btn'); 
        if(adminBtn) adminBtn.classList.add('active'); 
        renderAdminView(); 
    } else {
        openAdminCheck(); 
    } 
}

function openAdminCheck() {
    document.getElementById('modal-title').innerText = '관리자 로그인';
    document.getElementById('modal-action-type').value = 'admin';
    
    // 아이디 칸 숨기기
    var inputId = document.getElementById('input-id'); 
    if(inputId) inputId.style.display = 'none';
    
    // 비밀번호 칸 초기화
    var inputPw = document.getElementById('input-pw'); 
    if(inputPw) inputPw.value = '';
    
    document.getElementById('modal-overlay').classList.remove('hidden');
    
    // [핵심] 0.1초 뒤에 비밀번호 입력칸으로 포커스 이동
    if(inputPw) {
        setTimeout(function() { inputPw.focus(); }, 100);
    }
}
// [5] 로그인 확인 및 처리 함수 (최종 통합본)
// [javascript.html] confirmModal 함수 수정 (비밀번호 데이터 함께 로드)
function confirmModal() { 
  var id = document.getElementById('input-id').value; 
  var pw = document.getElementById('input-pw').value; 
  var type = document.getElementById('modal-action-type').value;

  // --- [Case 1] 내 정보 보기 ---
  if(type === 'user-tab-login') {
      callApi('verifyUser', {id: id, pw: pw}).then(function(user) { 
          if(user) { 
              closeModal(); 
              currentUser = user; 
              showAutoCloseAlert("환영합니다, " + user.name + "님!"); 
              showTabContent('tab-user-info'); 
              renderUserTab(); 
          } 
          else { showCustomAlert("아이디 또는 비밀번호가 틀렸습니다."); } 
      });
      return; 
  }

  // --- [Case 2] 사이트/계정 탭 접근 (수정됨: 무조건 사용자 인증으로 통일) ---
  if(type === 'site-access') {
      // 관리자든 사용자든 상관없이 'authenticateUser'로 사용자 시트에서 확인
      callApi('authenticateUser', {id: id, pw: pw}).then(function(res) { 
          if(res.result === 'SUCCESS') { 
              closeModal(); 
              currentUser = res.user; 
              
              // 로그인 성공 -> 서버에서 비밀번호 포함된 데이터 가져오기
              fetchSecureSites(id, pw); 
              showTabContent('tab-edu');
          } 
          else if (res.result === 'WRONG_PW') { showCustomAlert("비밀번호가 틀렸습니다."); } 
          else if (res.result === 'NO_ID') { showCustomAlert("등록된 사용자가 아닙니다."); } 
          else { showCustomAlert("오류가 발생했습니다."); } 
      });
      return;
  }
  
  // --- [Case 3] 관리자 설정 탭 접근 ---
  if(type === 'admin') { 
    callApi('checkPermission', {id: 'admin', pw: pw, type: 'admin'}).then(function(isAdmin) { 
          if(isAdmin) { 
              closeModal(); 
              isAdminLoggedIn = true; 
              currentAdminPw = pw; // [추가] 중요! 관리자 비밀번호를 기억해둠
              showAutoCloseAlert("관리자 접속 성공"); 
              callApi('getAdminUserList', {pw: pw}).then(function(res) { 
                  if(res.users) { globalData.users = res.users; renderUserMngTable(); } 
              }); 
              switchTab('tab-admin'); 
          } 
          else { showCustomAlert('비밀번호가 틀렸습니다.'); } 
      });
    return; 
  }

  // --- [Case 4] 일반 메뉴 통합 로그인 ---
  callApi('authenticateUser', {id: id, pw: pw})
    .then(function(res) {
        if (res.result === 'SUCCESS') {
            closeModal();
            currentUser = res.user; 
            showAutoCloseAlert("로그인 성공! (" + currentUser.name + ")");
            
            var requiredPerm = type; 
            if (type.startsWith('dept_manage_')) requiredPerm = '학교자료';

            if (currentUser.permissions && currentUser.permissions.includes(requiredPerm)) {
                setTimeout(function() { runMenuAction(type); }, 100);
            } else {
                showCustomAlert("사용권한이 없습니다.<br><span style='font-size:0.9rem; color:#666; display:block; margin-top:5px;'>('" + requiredPerm + "' 권한 필요)</span>");
            }
        } 
        else if (res.result === 'NO_ID') { showCustomAlert("등록된 사용자가 아닙니다."); } 
        else if (res.result === 'WRONG_PW') { showCustomAlert("비밀번호가 틀렸습니다."); } 
        else { showCustomAlert("로그인 오류가 발생했습니다."); }
    })
    .catch(function(err) { showCustomAlert("오류: " + err); });
}

// [추가] 로그인 성공 시 교육사이트 비밀번호 불러오기
function fetchSecureSites(id, pw) {
    // 사용자에게 진행 상황을 알림
    showCustomAlert("🔒 보안 데이터를 가져오는 중...");
    // 2. [추가] 현재 뜬 알림창에서 '확인' 버튼만 찾아 숨기기
    // .custom-alert-box 내부에 있는 button 요소를 선택합니다.
    var alertBtn = document.querySelector('#custom-alert-overlay .custom-alert-box button');
    if (alertBtn) {
        alertBtn.style.display = 'none';
    }
    
    callApi('getEduSiteListForUser', {id: id, pw: pw})
      .then(function(res) {
          // [수정] 서버 응답이 객체인 경우와 배열인 경우 모두 처리
          var sites = null;
          if (res && res.eduSites) {
              sites = res.eduSites; // { eduSites: [...] } 형태
          } else if (Array.isArray(res)) {
              sites = res; // [...] 배열 직접 반환 형태
          }
          
          if(sites) {
              globalData.eduSites = sites; 
              renderSiteTable();       // 메인 화면 갱신 (비번 보임)
              renderSiteManageTable(); // 관리 화면 갱신
              
              // 성공 알림 (1초 뒤 자동 닫힘)
              showCustomAlert("✅ 데이터 로드 완료!");
              setTimeout(closeCustomAlert, 1000);
          } else {
              showCustomAlert("데이터를 가져왔으나 비어있습니다.");
          }
      })
      .catch(function(err) {
          console.error("사이트 정보 로드 실패:", err);
          showCustomAlert("❌ 로드 실패: " + err);
      });
}

function closeModal() { document.getElementById('modal-overlay').classList.add('hidden'); }

// --------------------------------------------------------
//  렌더링 관련 함수들 (기존 유지)
// --------------------------------------------------------

function renderSchoolTab() {
  var grid = document.getElementById('school-dept-grid');
  if (!grid) return;
  grid.innerHTML = '';

  var leftCol = document.createElement('div');
  leftCol.className = 'dept-column';
  
  var rightCol = document.createElement('div');
  rightCol.className = 'dept-column';

  var schoolList = globalData.schoolData || [];
  
  // [★중요] 유효한 부서(이름이 있는 경우)만 골라내기 위한 카운터
  var validCount = 0;

  schoolList.forEach(function(row, index) {
      // 1. 부서 이름 가져오기
      var deptNameRaw = row['부서'];

      // [★핵심 수정] 부서 이름이 비어있으면 아예 건너뜀 (화면에 안 그림)
      if (!deptNameRaw || String(deptNameRaw).trim() === "") {
          return; 
      }
      
      // 유효한 부서일 때만 카운트 증가 및 처리
      validCount++;
      var i = index + 1; // 내부 데이터 연결용 인덱스 (기존 유지)
      var deptName = String(deptNameRaw).trim();
      var deptData = globalData['dept' + i] || [];

      var card = document.createElement('div');
      card.className = 'card';
      card.style.height = 'auto'; 
      card.style.minHeight = '150px'; 
      card.style.marginBottom = '20px';

      var header = document.createElement('div');
      header.className = 'card-header';
      
      // 자료 관리 버튼 연결
      header.innerHTML = '<h2>📁 ' + deptName + '</h2><span class="material-icons add-btn" onclick="checkAuthAndRun(\'dept_manage_' + i + '\')" title="자료 관리">add_circle</span>';
      
      card.appendChild(header);

      var content = document.createElement('div');
      content.style.padding = '0 10px 15px 10px'; 
      content.style.flex = '1';

      if (deptData.length > 0) {
          deptData.forEach(function(link) {
              var item = document.createElement('div');
              item.className = 'dashboard-link-item';
              var name = link['자료명'] || link['링크명'];
              
              if (link['URL'] && link['URL'].trim() !== "") {
                  item.innerHTML = '<a href="' + link['URL'] + '" target="_blank" class="dashboard-link-content"><span class="material-icons link-icon">link</span><span>' + name + '</span></a>';
              } else {
                  item.innerHTML = '<div class="dashboard-link-content" style="cursor: default; color: #555;"><span class="material-icons link-icon" style="color: #FF9800;">description</span><span>' + name + '</span></div>';
              }
              content.appendChild(item);
          });
      } else {
          content.innerHTML = '<div style="color:#999; text-align:center; margin-top:20px;">등록된 자료 없음</div>';
      }
      
      card.appendChild(content);

      // [수정] validCount(실제 그려진 순서)를 기준으로 좌우 배치
      // (index를 쓰면 빈 행 때문에 구멍이 생길 수 있음)
      if (validCount % 2 !== 0) {
          leftCol.appendChild(card);  // 홀수 번째 (1, 3, 5...) -> 왼쪽
      } else {
          rightCol.appendChild(card); // 짝수 번째 (2, 4, 6...) -> 오른쪽
      }
  });

  grid.appendChild(leftCol);
  grid.appendChild(rightCol);
}

function requestDeptAuth(deptNum) {
  document.getElementById('modal-title').innerText = '부서 자료 관리 로그인';
  document.getElementById('modal-action-type').value = 'dept_manage_' + deptNum;
  document.getElementById('input-id').style.display = 'block';
  document.getElementById('input-id').value = '';
  document.getElementById('input-pw').value = '';
  document.getElementById('modal-overlay').classList.remove('hidden');
  document.getElementById('input-id').focus();
}

// ==========================================
// [학교 자료(부서)] 관리 및 입력 창 관련 함수 (통합 수정)
// ==========================================

// 1. 부서 자료 관리 목록 창 열기
function openDeptLinkModal(deptNum) {
  document.getElementById('dept-edit-num').value = deptNum;
  
  // 부서 이름 가져오기
  var deptName = '부서' + deptNum;
  if (globalData.schoolData && globalData.schoolData.length >= deptNum) {
       var row = globalData.schoolData[deptNum-1];
       if(row && row['부서']) deptName = row['부서'];
  }
  
  // 제목 설정: (X) 닫기 버튼만 추가
  var titleEl = document.getElementById('dept-modal-title');
  if(titleEl) {
      titleEl.innerHTML = '🔗 ' + deptName + ' 자료 관리' + 
      '<span class="material-icons modal-close-x" onclick="closeDeptLinkModal()" title="닫기">close</span>';
  }

  // 순서 저장 버튼 주입 (테이블 위에)
  injectSortSaveButton('dept-link-modal', 'btn-sort-save-dept', 'saveDeptLinkChanges(' + deptNum + ')', 'dept-link-tbody');

  resetDeptLinkForm();
  renderDeptLinkTable();
  
  document.getElementById('dept-link-modal').classList.remove('hidden');
}

// 2. 부서 자료 관리 창 닫기
function closeDeptLinkModal() {
  document.getElementById('dept-link-modal').classList.add('hidden');
  loadMainData(); // 메인 화면(부서명 변경 등 반영) 갱신
}

// 3. [추가] 자료 입력(플로팅) 창 열기
function openDeptInputForm() {
    resetDeptLinkForm();
    document.getElementById('dept-input-modal').classList.remove('hidden');
}

// 4. [추가] 자료 입력(플로팅) 창 닫기
function closeDeptInputModal() {
    document.getElementById('dept-input-modal').classList.add('hidden');
}

// 5. 입력창 초기화
function resetDeptLinkForm() {
  document.getElementById('dept-link-name').value = '';
  document.getElementById('dept-link-url').value = '';
  document.getElementById('dept-link-index').value = '';
  
  // 부서명 설정 칸도 현재 값으로 리셋
  var deptNum = document.getElementById('dept-edit-num').value;
  var currentName = '';
  if (globalData.schoolData && globalData.schoolData.length >= deptNum) {
       var row = globalData.schoolData[deptNum-1];
       if(row && row['부서']) currentName = row['부서'];
  }
  document.getElementById('dept-name-setting').value = currentName;
}

// 6. 목록 그리기 함수
function renderDeptLinkTable() {
  var deptNum = document.getElementById('dept-edit-num').value;
  var tbody = document.getElementById('dept-link-tbody');
  tbody.innerHTML = '';
  
  var data = globalData['dept' + deptNum];
  if (!data) return;

  data.forEach(function(link, idx) {
      var tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="text-align:center;">
            <span class="material-icons drag-handle">drag_handle</span>
        </td>
        <td>${link['자료명']}</td>
        <td style="font-size:0.8rem; color:#666;">${link['URL']}</td>
        <td style="text-align: center !important;"> <button class="btn-confirm" onclick="editDeptLinkItem(${idx})" style="padding:5px 10px; font-size:0.8rem;">수정</button>
            <button class="btn-cancel" onclick="deleteDeptLinkItem(${idx})" style="padding:5px 10px; font-size:0.8rem;">삭제</button>
        </td>`;
      tbody.appendChild(tr);
  });

  // 드래그 정렬 활성화
  enableDragSort('dept-link-tbody', function(from, to) {
      var list = globalData['dept' + deptNum];
      var movedItem = list.splice(from, 1)[0];
      list.splice(to, 0, movedItem);
      
      renderDeptLinkTable(); 
      
      var btn = document.getElementById('btn-sort-save-dept');
      if(btn) btn.style.display = 'block'; 
  });
}

// 7. 저장 버튼 클릭 시
function handleDeptLinkSubmit() {
  var deptNum = document.getElementById('dept-edit-num').value;
  var name = document.getElementById('dept-link-name').value;
  var url = document.getElementById('dept-link-url').value;
  var idx = document.getElementById('dept-link-index').value;

  if (!name) { showCustomAlert("자료명(내용)은 필수입니다."); return; }

  if (!globalData['dept' + deptNum]) globalData['dept' + deptNum] = [];

  var safeUrl = url ? url : "";
  var newItem = { '자료명': name, 'URL': safeUrl };

  // 데이터 갱신
  if (idx !== "") {
      globalData['dept' + deptNum][idx] = newItem;
  } else {
      globalData['dept' + deptNum].push(newItem);
  }
  
  saveDeptLinkChanges(deptNum);
}

// 8. 삭제 함수
function deleteDeptLinkItem(idx) {
    showCustomConfirm("정말 이 자료를 삭제하시겠습니까?", function() {
        var deptNum = document.getElementById('dept-edit-num').value;
        globalData['dept' + deptNum].splice(idx, 1);
        saveDeptLinkChanges(deptNum);
    });
}

// 9. 목록에서 [수정] 버튼 클릭 시
function editDeptLinkItem(idx) {
  var deptNum = document.getElementById('dept-edit-num').value;
  var link = globalData['dept' + deptNum][idx];
  
  // 값 채우기
  document.getElementById('dept-link-name').value = link['자료명'];
  document.getElementById('dept-link-url').value = link['URL'];
  document.getElementById('dept-link-index').value = idx;
  
  // 입력 모달 띄우기
  document.getElementById('dept-input-modal').classList.remove('hidden');
}

// 10. 실제 서버 저장 함수
function saveDeptLinkChanges(deptNum) {
  var data = globalData['dept' + deptNum];
  var dataToSave = data.map(function(l) { return [l['자료명'], l['URL']]; });
  
  callApi('saveDeptLinks', {deptNum: deptNum, linkArray: dataToSave})
    .then(function() {
        showToast("저장되었습니다.");
        
        closeDeptInputModal(); // 입력 창 닫기
        resetDeptLinkForm();
        renderDeptLinkTable(); // 목록 창 갱신
        
        // 순서 저장 버튼 숨기기
        var btn = document.getElementById('btn-sort-save-dept');
        if(btn) btn.style.display = 'none';
    });
}

function renderSiteTable() {
    var tbody = document.querySelector('#edu-site-table tbody'); 
    tbody.innerHTML = '';
    
    // 버튼 권한 확인
    var hasAuth = (typeof isAdminLoggedIn !== 'undefined' && isAdminLoggedIn) || 
                  (currentUser && currentUser.permissions && currentUser.permissions.includes('사이트/계정'));
    
    var addBtn = document.getElementById('edu-add-btn'); 
    if (addBtn) addBtn.style.display = hasAuth ? 'inline-block' : 'none';
    
    if(!globalData.eduSites) {
        // 데이터가 아직 없으면(로그인 전) 아무것도 안 그림
        return; 
    }

    globalData.eduSites.forEach(function(row) {
        var tr = document.createElement('tr');
        
        // 1. 사이트명 (링크 포함)
        var tdName = document.createElement('td');
        var url = row['URL'] || row['주소'];
        var name = row['사이트명'] || '';
        if (url && url.trim() !== "") {
            tdName.innerHTML = '<a href="' + url + '" target="_blank" class="site-link-style"><span class="material-icons link-icon">link</span><span>' + name + '</span></a>';
        } else {
            tdName.innerHTML = '<div class="site-link-style no-link"><span class="material-icons link-icon" style="color:#FF9800;">description</span><span>' + name + '</span></div>';
        }
        tr.appendChild(tdName);

        // 2. ID
        var tdId = document.createElement('td'); 
        tdId.innerText = row['아이디'] || ''; 
        tr.appendChild(tdId);
        
        // 3. PW (데이터가 있으면 표시, 없으면 빈칸)
        var tdPw = document.createElement('td'); 
        tdPw.innerText = row['비밀번호'] || ''; 
        tr.appendChild(tdPw);
        
        // 4. 비고
        var tdNote = document.createElement('td'); 
        tdNote.innerText = row['비고'] || ''; 
        tr.appendChild(tdNote);
        
        tbody.appendChild(tr);
    });
}

// ==========================================
// [사이트/계정] 관리 및 입력 창 관련 함수 (통합 수정)
// ==========================================

// 1. 사이트 관리 목록 창 열기
function openSiteManager() { 
    document.getElementById('site-manage-modal').classList.remove('hidden'); 
    
    // 제목 설정: (X) 닫기 버튼만 추가
    var header = document.querySelector('#site-manage-modal h3') || document.querySelector('#site-manage-modal h2');
    if(header) {
        header.innerHTML = '🌐 사이트 및 계정 관리' +
        '<span class="material-icons modal-close-x" onclick="closeSiteManager()" title="닫기">close</span>';
    }

    // 순서 저장 버튼 주입 (테이블 위에)
    injectSortSaveButton('site-manage-modal', 'btn-sort-save-site', 'saveSiteChanges()', 'site-admin-tbody');

    resetSiteForm(); 
    renderSiteManageTable(); 
}

// 2. 사이트 관리 창 닫기
function closeSiteManager() { 
    document.getElementById('site-manage-modal').classList.add('hidden'); 
}

// 3. [추가] 사이트 입력(플로팅) 창 열기
function openSiteInputForm() {
    resetSiteForm();
    document.getElementById('site-input-modal').classList.remove('hidden');
}

// 4. [추가] 사이트 입력(플로팅) 창 닫기
function closeSiteInputModal() {
    document.getElementById('site-input-modal').classList.add('hidden');
}

// 5. 입력창 초기화
function resetSiteForm() { 
    document.getElementById('site-input-name').value = ''; 
    document.getElementById('site-input-url').value = ''; 
    document.getElementById('site-input-id').value = ''; 
    document.getElementById('site-input-pw').value = ''; 
    document.getElementById('site-input-note').value = ''; 
    document.getElementById('site-edit-index').value = ''; 
}

// 6. 목록 그리기 함수
function renderSiteManageTable() {
    var tbody = document.getElementById('site-admin-tbody'); 
    tbody.innerHTML = ''; 
    
    if(!globalData.eduSites) return;

    globalData.eduSites.forEach(function(row, idx) {
        var tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="text-align:center;">
              <span class="material-icons drag-handle">drag_handle</span>
          </td>
          <td>${row['사이트명']}</td>
          <td style="font-size:0.8rem; color:#666;">${row['주소']||row['URL']||''}</td>
          <td>${row['아이디']||''}</td>
          <td>${row['비밀번호']||''}</td>
          <td>${row['비고']||''}</td>
          <td>
              <button class="btn-confirm" onclick="editSiteItem(${idx})" style="padding:5px 10px; font-size:0.8rem;">수정</button>
              <button class="btn-cancel" onclick="deleteSiteItem(${idx})" style="padding:5px 10px; font-size:0.8rem;">삭제</button>
          </td>`;
        tbody.appendChild(tr);
    });

    // 드래그 정렬 활성화
    enableDragSort('site-admin-tbody', function(from, to) {
        var list = globalData.eduSites;
        var movedItem = list.splice(from, 1)[0];
        list.splice(to, 0, movedItem);
        
        renderSiteManageTable();
        
        var btn = document.getElementById('btn-sort-save-site');
        if(btn) btn.style.display = 'block'; // 버튼 표시
    });
}

// 7. 저장 버튼 클릭 시
function handleSiteSubmit() { 
    var name = document.getElementById('site-input-name').value; 
    var url = document.getElementById('site-input-url').value; 
    var id = document.getElementById('site-input-id').value; 
    var pw = document.getElementById('site-input-pw').value; 
    var note = document.getElementById('site-input-note').value; 
    var idx = document.getElementById('site-edit-index').value; 

    if(!name) { showCustomAlert("사이트명은 필수입니다."); return; } 

    var newObj = { '사이트명': name, '주소': url, '아이디': id, '비밀번호': pw, '비고': note, 'URL': url }; 
    
    // 데이터 갱신
    if(idx !== "") { 
        globalData.eduSites[idx] = newObj; 
    } else { 
        if(!globalData.eduSites) globalData.eduSites = []; 
        globalData.eduSites.push(newObj); 
    } 
    
    // 즉시 저장 요청
    saveSiteChanges(); 
}

// 8. 삭제 함수
function deleteSiteItem(idx) { 
    showCustomConfirm("정말 삭제하시겠습니까?", function() { 
        globalData.eduSites.splice(idx, 1); 
        saveSiteChanges(); 
    }); 
}

// 9. 목록에서 [수정] 버튼 클릭 시
function editSiteItem(idx) { 
    var item = globalData.eduSites[idx]; 
    
    // 값 채우기
    document.getElementById('site-input-name').value = item['사이트명'] || ''; 
    document.getElementById('site-input-url').value = item['주소'] || item['URL'] || ''; 
    document.getElementById('site-input-id').value = item['아이디'] || ''; 
    document.getElementById('site-input-pw').value = item['비밀번호'] || ''; 
    document.getElementById('site-input-note').value = item['비고'] || ''; 
    document.getElementById('site-edit-index').value = idx; 
    
    // 입력 모달 띄우기
    document.getElementById('site-input-modal').classList.remove('hidden');
}

// 10. 실제 서버 저장 함수
function saveSiteChanges() { 
    var dataToSave = globalData.eduSites.map(function(s) { return [s['사이트명'], s['주소'] || s['URL'], s['아이디'], s['비밀번호'], s['비고']]; }); 
    
    callApi('saveAllSites', {siteArray: dataToSave})
      .then(function() { 
          showToast("저장되었습니다."); 
          
          closeSiteInputModal(); // 입력 창 닫기
          renderSiteManageTable(); // 관리 창 갱신
          renderSiteTable(); // 메인 화면 갱신
          loadMainData(); 

          // 순서 저장 버튼 숨기기
          var btn = document.getElementById('btn-sort-save-site');
          if(btn) btn.style.display = 'none';
      });
}

function changeCalendarMonth(offset) {
    if (!currentCalendarViewDate) currentCalendarViewDate = new Date();
    currentCalendarViewDate.setMonth(currentCalendarViewDate.getMonth() + offset);
    renderCalendarTab();
}
function renderCalendarTab() {
    // 1. 현재 달력의 연/월 가져오기
    var targetDate = currentCalendarViewDate || new Date(); 
    var year = targetDate.getFullYear();
    var month = targetDate.getMonth(); // 0~11

    // 2. 제목 업데이트 (보라색 적용)
    var titleEl = document.getElementById('cal-title');
    if(titleEl) {
        titleEl.innerText = year + '. ' + String(month + 1).padStart(2, '0');
        titleEl.style.color = '#7C3AED'; 
        titleEl.style.fontWeight = 'bold';
    }

    var container = document.getElementById('cal-body');
    if(!container) return;
    container.innerHTML = ''; 
    
    // 3. 요일 헤더 그리기
    var days = ['일','월','화','수','목','금','토'];
    days.forEach(function(d) {
        var h = document.createElement('div');
        h.className = 'cal-header-cell'; // CSS 클래스 적용
        h.innerText = d;
        container.appendChild(h);
    });

    // 4. 날짜 칸 계산
    var firstDay = new Date(year, month, 1).getDay();
    var lastDate = new Date(year, month + 1, 0).getDate(); 
    
    // (1) 지난달 빈칸 채우기
    for(var i=0; i<firstDay; i++) {
        var empty = document.createElement('div');
        empty.className = 'cal-cell';
        empty.style.backgroundColor = '#fafafa'; // 빈칸은 회색조
        container.appendChild(empty);
    }
    
    // (2) 이번달 날짜 채우기
    for(var d=1; d<=lastDate; d++) {
        var cell = document.createElement('div');
        cell.className = 'cal-cell'; // CSS 클래스 적용
        
        var dateStr = year + '-' + String(month+1).padStart(2,'0') + '-' + String(d).padStart(2,'0');
        var dayOfWeek = new Date(year, month, d).getDay();
        
        // 데이터 찾기
        var dayData = null;
        var isHoliday = false;
        if(globalData.dailyData) {
            dayData = globalData.dailyData.find(function(row) { return row['날짜'] === dateStr; });
            if(dayData && dayData['휴업일'] && dayData['휴업일'] !== '주말') isHoliday = true;
        }

        // 오늘 날짜 표시 (보라색 테두리)
        var today = new Date();
        if(year === today.getFullYear() && month === today.getMonth() && d === today.getDate()) {
            cell.style.boxShadow = 'inset 0 0 0 2px #7C3AED'; 
        }

        // 날짜 숫자 표시
        var dateSpan = document.createElement('span');
        dateSpan.className = 'cal-date';
        dateSpan.innerText = d;
        dateSpan.style.fontWeight = 'bold';
        dateSpan.style.marginBottom = '5px';
        dateSpan.style.fontSize = '0.9rem';
        
        // 일요일/공휴일 빨강, 토요일 파랑
        if(dayOfWeek === 0 || isHoliday) dateSpan.style.color = '#D32F2F';
        else if(dayOfWeek === 6) dateSpan.style.color = '#1976D2';
        
        cell.appendChild(dateSpan);

        // 내용 표시
        if(dayData) {
            var contentDiv = document.createElement('div');
            contentDiv.className = 'cal-content';
            
            // 휴업일
            if(isHoliday) {
                contentDiv.innerHTML += '<span class="cal-holiday">🏖️ ' + dayData['휴업일'] + '</span>';
            }
            // 행사
            if(dayData['행사']) {
                contentDiv.innerHTML += '<span class="cal-event">🔹 ' + dayData['행사'] + '</span>';
            }
            // 주요활동 (★여기가 핵심: 줄바꿈 CSS가 적용된 클래스 사용)
            if(dayData['주요활동']) {
                contentDiv.innerHTML += '<span class="cal-activity">' + dayData['주요활동'] + '</span>';
            }
            cell.appendChild(contentDiv);
        }
        container.appendChild(cell);
    }
}

function renderTimeTable() {
  var table = document.getElementById('time-table'); 
  var thead = table.querySelector('thead'); 
  var tbody = table.querySelector('tbody'); 
  thead.innerHTML = ''; 
  tbody.innerHTML = '';
  
  if(!globalData.timeTable || globalData.timeTable.length === 0 || !globalData.timeTableHeaders) { 
      tbody.innerHTML = '<tr><td>등록된 시간표 데이터가 없습니다.</td></tr>'; 
      return; 
  }
  
  var columns = globalData.timeTableHeaders; 
  
  var trHead = document.createElement('tr'); 
  columns.forEach(function(col) { 
      var th = document.createElement('th'); 
      th.innerText = col; 
      trHead.appendChild(th); 
  }); 
  thead.appendChild(trHead);
  
  globalData.timeTable.forEach(function(row) { 
      var isEmptyRow = columns.every(function(col) { return !row[col] || String(row[col]).trim() === ''; });

      if (!isEmptyRow) {
          var tr = document.createElement('tr'); 
          columns.forEach(function(col) { 
              var td = document.createElement('td'); 
              td.innerText = row[col] || ''; 
              tr.appendChild(td); 
          }); 
          tbody.appendChild(tr); 
      }
  });
}
function openTimeTableEditor() {
    var table = document.getElementById('timetable-editor-table'); var thead = table.querySelector('thead'); var tbody = table.querySelector('tbody'); thead.innerHTML = ''; tbody.innerHTML = '';
    var columns = globalData.timeTableHeaders || []; var data = globalData.timeTable || [];
    var trHead = document.createElement('tr'); columns.forEach(function(col) { var th = document.createElement('th'); var input = document.createElement('input'); input.type = 'text'; input.className = 'full-width'; input.value = col; input.style.textAlign = 'center'; input.style.fontWeight = 'bold'; th.appendChild(input); trHead.appendChild(th); }); thead.appendChild(trHead);
    data.forEach(function(row) { var tr = document.createElement('tr'); columns.forEach(function(col) { var td = document.createElement('td'); var textarea = document.createElement('textarea'); textarea.className = 'input-cell full-width'; textarea.value = row[col] || ''; textarea.style.textAlign = 'center'; textarea.rows = 1; textarea.oninput = function() { autoResize(this); }; td.appendChild(textarea); tr.appendChild(td); }); tbody.appendChild(tr); });
    document.getElementById('timetable-edit-modal').classList.remove('hidden'); setTimeout(function() { tbody.querySelectorAll('textarea').forEach(function(el) { autoResize(el); }); }, 0);
}
function closeTimeTableEditor() { document.getElementById('timetable-edit-modal').classList.add('hidden'); }

function saveTimeTableData() {
    var table = document.getElementById('timetable-editor-table'); var theadInputs = table.querySelectorAll('thead tr th input'); var tbodyRows = table.querySelectorAll('tbody tr');
    var newHeaders = []; theadInputs.forEach(function(input) { newHeaders.push(input.value); }); var newData = []; newData.push(newHeaders); 
    tbodyRows.forEach(function(tr) { var rowData = []; tr.querySelectorAll('td textarea').forEach(function(input) { rowData.push(input.value); }); newData.push(rowData); });
    
    showCustomConfirm("일과 시간표를 저장하시겠습니까?", function() { 
        callApi('saveTimeTable', {dataArray: newData})
          .then(function() { showToast("저장 완료 ✅"); closeTimeTableEditor(); loadMainData(); })
          .catch(function(err) { showCustomAlert("저장 실패: " + err); });
    });
}

function openStudentStatusEditor() {
    var table = document.getElementById('student-editor-table'); 
    var thead = table.querySelector('thead'); 
    var tbody = table.querySelector('tbody'); 
    thead.innerHTML = ''; tbody.innerHTML = '';
    
    var headers = ['학년', '반', '남', '여', '계', '비고'];
    var trHead = document.createElement('tr'); 
    headers.forEach(function(col) { 
        var th = document.createElement('th'); 
        th.innerText = col; 
        trHead.appendChild(th); 
    }); 
    thead.appendChild(trHead);

    var existingData = globalData.studentStatus || [];
    for(var i=0; i<80; i++) {
        var rowData = existingData[i] || {};
        var tr = document.createElement('tr');
        headers.forEach(function(col) {
            var td = document.createElement('td');
            var input = document.createElement('input');
            input.type = 'text';
            input.className = 'input-cell full-width';
            input.value = rowData[col] || '';
            input.style.textAlign = 'center';
            td.appendChild(input);
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    }
    document.getElementById('student-edit-modal').classList.remove('hidden');
}
function closeStudentStatusEditor() { document.getElementById('student-edit-modal').classList.add('hidden'); }

function saveStudentStatusData() {
    var table = document.getElementById('student-editor-table');
    var rows = table.querySelectorAll('tbody tr');
    var newData = [];
    newData.push(['학년', '반', '남', '여', '계', '비고']);
    rows.forEach(function(tr) {
        var rowData = [];
        var hasData = false;
        tr.querySelectorAll('input').forEach(function(input) {
            rowData.push(input.value);
            if(input.value.trim() !== "") hasData = true;
        });
        if(hasData) newData.push(rowData);
    });
    
    showCustomConfirm("학생 현황을 저장하시겠습니까?", function() { 
        callApi('saveStudentStatus', {dataArray: newData})
          .then(function() { showToast("저장 완료 ✅"); closeStudentStatusEditor(); loadMainData(); })
          .catch(function(err) { showCustomAlert("저장 실패: " + err); });
    });
}

function renderUserTab() { if(!currentUser) return; document.getElementById('user-profile-name').innerText = currentUser.name; var permContainer = document.getElementById('user-profile-perms'); permContainer.innerHTML = ''; if(currentUser.permissions && currentUser.permissions.length > 0) { currentUser.permissions.forEach(function(p) { permContainer.innerHTML += '<span class="perm-badge">' + p + '</span>'; }); } else { permContainer.innerHTML = '<span style="color:#999;">권한 없음</span>'; } }

function changeUserPassword() { 
  if(!currentUser) return; 
  
  var newPw = document.getElementById('user-new-pw').value; 
  var confirmPw = document.getElementById('user-new-pw-confirm').value; // 확인 값 가져오기

  if(!newPw) { showCustomAlert("새 비밀번호를 입력하세요."); return; } 
  
  // [추가] 비밀번호 일치 검사
  if(newPw !== confirmPw) {
      showCustomAlert("비밀번호가 일치하지 않습니다.\n다시 확인해주세요.");
      return;
  }
  
  showCustomConfirm("비밀번호를 변경하시겠습니까?", function() { 
      callApi('updateUserPassword', {id: currentUser.name, newPw: newPw})
        .then(function() { 
            showCustomAlert("비밀번호가 변경되었습니다. ✅"); 
            // 입력창 초기화
            document.getElementById('user-new-pw').value = ''; 
            document.getElementById('user-new-pw-confirm').value = ''; 
        })
        .catch(function(err) { showCustomAlert("변경 실패: " + err); });
  }); 
}

function autoResize(el) { el.style.height = '1px'; el.style.height = (el.scrollHeight + 2) + 'px'; }

function handleMonthlyInput(el) { 
  autoResize(el); 
  if (el.saveTimeout) clearTimeout(el.saveTimeout); 
  el.style.borderBottom = "2px solid #FF9800"; 
  
  el.saveTimeout = setTimeout(function() { 
      var tr = el.closest('tr'); 
      var dataObj = { 
          date: tr.querySelector('.m-date').value, 
          event: tr.querySelector('.m-event').value, // <-- 여기 추가됨
          activity: tr.querySelector('.m-activity').value, 
          person: tr.querySelector('.m-person').value, 
          note: tr.querySelector('.m-note').value 
      };
      
      callApi('saveMonthlyBulk', {dataList: [dataObj]})
        .then(function() { el.style.borderBottom = "none"; })
        .catch(function(err) { el.style.borderBottom = "2px solid red"; showCustomAlert("자동 저장 실패: " + err); });
  }, 1000); 
}

function renderDailyView() { if(!globalData.dailyData) return; var todayStr = getYmdString(new Date()); var todayData = globalData.dailyData.find(function(d) { return d['날짜'] === todayStr; }); var content = (todayData && todayData['일과운영']) ? todayData['일과운영'] : "등록된 내용이 없습니다."; document.getElementById('today-op-content').innerHTML = content; var otherContent = "내용 없음"; if (globalData.additionalData) { var item = globalData.additionalData.find(function(row) { return row['종류'] === '기타안내사항'; }); if (item) otherContent = item['내용'] || "내용 없음"; } document.getElementById('other-info-content').innerHTML = otherContent; renderWeeklySlider(); }
function renderWeeklySlider() {
    var container = document.getElementById('weekly-slider');
    container.innerHTML = '';
    var baseDate = new Date();
    baseDate.setDate(baseDate.getDate() + currentOffset);
    
    for(var i=0; i<5; i++) {
        var targetDate = new Date(baseDate);
        targetDate.setDate(baseDate.getDate() + i);
        var targetStr = getYmdString(targetDate);
        var dayData = globalData.dailyData.find(function(d) { return d['날짜'] === targetStr; }) || {};
        
        var div = document.createElement('div');
        div.className = 'day-card';
        if(targetStr === getYmdString(new Date())) div.classList.add('today');
        
        // ▼▼▼ ★추가: 클릭하면 상세 보기 창 띄우기 설정 ▼▼▼
        div.style.cursor = 'pointer'; // 마우스 올리면 손가락 모양으로 변경
        div.onclick = (function(str) { 
            return function() { openDayDetailModal(str); }; 
        })(targetStr); // 클릭 시 해당 날짜 데이터를 모달에 전달
        // ▲▲▲ ★추가 끝 ▲▲▲

        var dStr = (targetDate.getMonth()+1) + '.' + targetDate.getDate() + '(' + ['일','월','화','수','목','금','토'][targetDate.getDay()] + ')';
        var holClass = (targetDate.getDay()===0||targetDate.getDay()===6||dayData['휴업일']) ? 'holiday-text' : '';
        
        var contentHtml = '<div class="day-content">';
        if(dayData['휴업일'] && dayData['휴업일'] !== '주말') contentHtml += '<div class="day-holiday-label">🏖️ ' + dayData['휴업일'] + '</div>';
        if(dayData['행사']) contentHtml += '<div class="day-event">🔹 ' + dayData['행사'] + '</div>';
        
        // 주간 일정 카드 안에는 주요활동의 첫 줄만 보이게 하거나 그대로 둡니다.
        if(dayData['주요활동']) contentHtml += '<div class="day-activity">' + dayData['주요활동'] + '</div>';
        if(!dayData['휴업일'] && !dayData['행사'] && !dayData['주요활동']) contentHtml += '<div class="day-activity" style="color:#ccc;">-</div>';
        
        contentHtml += '</div>';
        div.innerHTML = '<span class="day-date ' + holClass + '">' + dStr + '</span>' + contentHtml;
        container.appendChild(div);
    }
}
function moveWeek(days) { currentOffset += days; renderWeeklySlider(); }

function renderGeneralTable(id, data, keys, type) { 
    var tbody = document.querySelector('#' + id + ' tbody'); 
    var thead = document.querySelector('#' + id + ' thead');
    tbody.innerHTML = ''; 
    
    if(keys && keys.length > 0) {
        thead.innerHTML = '';
        var trHead = document.createElement('tr');
        keys.forEach(function(k) {
            var th = document.createElement('th');
            th.innerText = k;
            trHead.appendChild(th);
        });
        if(type !== '학생현황') {
            var thManage = document.createElement('th');
            thManage.innerText = '관리';
            trHead.appendChild(thManage);
        }
        thead.appendChild(trHead);
    }

    if(!data) return; 
    
    data.forEach(function(row) { 
        var tr = document.createElement('tr'); 
        keys.forEach(function(k) { 
            var td = document.createElement('td'); 
            if((k==='URL'||k==='링크'||k==='바로가기'||k==='주소') && row[k]) { 
                var val = row[k]; 
                if(!val && k==='바로가기') val = row['링크']; 
                if(!val && k==='주소') val = row['URL']; 
                if(val) td.innerHTML = '<a href="' + val + '" target="_blank">이동</a>'; else td.innerText = '-'; 
            } else { 
                td.innerText = row[k]||''; 
            } 
            tr.appendChild(td); 
        }); 
        
        if(type !== '학생현황') {
            var delTd = document.createElement('td'); 
            var keyVal = row[keys[0]]; 
            delTd.innerHTML = '<button class="btn-danger" onclick="reqDeleteGeneralData(\'' + type + '\', \'' + keyVal + '\')">삭제</button>'; 
            tr.appendChild(delTd); 
        }
        tbody.appendChild(tr); 
    }); 
}

// [수정] DocumentFragment 적용
function renderSubstitute() { 
    var tbody = document.querySelector('#substitute-table tbody'); 
    tbody.innerHTML = ''; 
    
    if(!globalData.substitute || globalData.substitute.length === 0) { 
        tbody.innerHTML = '<tr><td colspan="8" style="color:#999; padding:30px 0; text-align:center;">등록된 보결 내용이 없습니다.</td></tr>';
        return; 
    }
    
    var today = new Date(); 
    today.setHours(0,0,0,0); 
    
    var sortedData = globalData.substitute.slice().sort(function(a,b) { return new Date(a['날짜']) - new Date(b['날짜']); }); 
    
    var hasDataToShow = false;
    
    // [최적화] Fragment 생성
    var docFrag = document.createDocumentFragment();

    sortedData.forEach(function(row) { 
        var rowDate = new Date(row['날짜']); 
        rowDate.setHours(0,0,0,0); 
        
        if (rowDate >= today) { 
            var hakban = row['학반'] ? row['학반'] : (row['학년'] && row['반'] ? row['학년'] + '-' + row['반'] : ''); 
            var tr = document.createElement('tr'); 
            
            if (rowDate.getTime() === today.getTime()) {
                tr.style.backgroundColor = '#FFEBEE'; 
                tr.style.fontWeight = 'bold';         
            }

            // 날짜
            var tdDate = document.createElement('td'); 
            tdDate.innerText = row['날짜']||''; 
            tr.appendChild(tdDate); 
            
            // 학반
            var tdClass = document.createElement('td'); 
            tdClass.innerText = hakban; 
            if (rowDate.getTime() !== today.getTime()) {
                tdClass.style.color = '#1976D2'; 
                tdClass.style.fontWeight = 'bold';
            }
            tr.appendChild(tdClass); 
            
            // 1~6교시
            for(var i=1; i<=6; i++) { 
                var td = document.createElement('td'); 
                td.innerText = row[i+'교시'] || ''; 
                tr.appendChild(td); 
            } 
            
            // [최적화] Fragment에 추가
            docFrag.appendChild(tr); 
            hasDataToShow = true;
        } 
    });

    if (!hasDataToShow) {
        var tr = document.createElement('tr');
        tr.innerHTML = '<td colspan="8" style="color:#999; padding:30px 0; text-align:center;">예정된 보결 수업이 없습니다.</td>';
        docFrag.appendChild(tr);
    }
    
    // [최적화] 실제 DOM 반영
    tbody.appendChild(docFrag);
}

function renderMonthly() {
    var tbody = document.querySelector('#monthly-table tbody');
    // 안전장치
    if (!tbody) {
        var table = document.getElementById('monthly-table');
        if (table) {
            table.innerHTML = '<thead><tr><th style="width:12%">날짜</th><th style="width:5%">요일</th><th style="width:13%">행사</th><th style="width:35%">주요활동</th><th style="width:10%">담당자</th><th style="width:25%">비고</th></tr></thead><tbody></tbody>';
            tbody = table.querySelector('tbody');
        } else return;
    }
    tbody.innerHTML = '';
    
    if (!globalData.dailyData) return;

    var targetDate = currentMonthlyViewDate || new Date(); 
    var year = targetDate.getFullYear();
    var month = String(targetDate.getMonth() + 1).padStart(2, '0');
    var targetMonthStr = year + '-' + month;

    var data = globalData.dailyData.filter(function(r) {
        return r['날짜'] && r['날짜'].startsWith(targetMonthStr);
    });

    // 수업일수 계산
    var schoolDaysCount = data.filter(function(row) {
        return !row['휴업일'] || row['휴업일'].trim() === "";
    }).length;

    var countEl = document.getElementById('monthly-school-days');
    if (countEl) {
        countEl.innerText = "수업일수: " + schoolDaysCount + "일";
    }

    // [최적화] DocumentFragment 생성
    var docFrag = document.createDocumentFragment();

    data.forEach(function(row) {
        var tr = document.createElement('tr');
        
        // 배경색 로직
        if (row['요일'] === '일' || (row['휴업일'] && row['휴업일'] !== '주말')) {
            tr.style.backgroundColor = '#FFF5F5';
        } else if (row['요일'] === '토') {
            tr.style.backgroundColor = '#F0F8FF';
        } else {
            tr.style.backgroundColor = 'white';
        }

        ['날짜', '요일', '행사', '주요활동', '담당자', '비고'].forEach(function(k) {
            var td = document.createElement('td');
            var val = row[k] || '';
            
            if (k === '행사' && row['휴업일'] && row['휴업일'] !== '주말') {
                td.innerHTML = '<span style="color:#D32F2F; font-weight:bold;">[' + row['휴업일'] + ']</span> ' + val;
            } else {
                td.innerText = val;
            }
            
            // 스타일 적용
            if (['날짜', '요일', '행사', '담당자'].includes(k)) {
                td.style.textAlign = 'center';
            }
            if (['주요활동', '담당자', '비고'].includes(k)) {
                td.style.verticalAlign = 'top';
                td.style.fontSize = '0.85rem';
                td.style.paddingTop = '8px';
            }
            if (k === '주요활동' || k === '비고') {
                td.style.textAlign = 'left';
                td.style.paddingLeft = '10px';
                td.style.whiteSpace = 'pre-wrap';
            }
            tr.appendChild(td);
        });
        
        // [최적화] tr을 fragment에 임시 저장
        docFrag.appendChild(tr);
    });

    if (data.length === 0) {
        var tr = document.createElement('tr');
        tr.innerHTML = '<td colspan="6" style="padding:30px; color:#999; text-align:center;">해당 월의 데이터가 없습니다.</td>';
        docFrag.appendChild(tr);
    }

    // [최적화] 완성된 조각을 한 번에 테이블에 붙임 (Reflow 1회 발생)
    tbody.appendChild(docFrag);
}

function renderLinks() { var cDash = document.getElementById('dashboard-links-container'); if(cDash) cDash.innerHTML = ''; if(!globalData.links) return; globalData.links.forEach(function(l) { if (cDash) { var div = document.createElement('div'); div.className = 'dashboard-link-item'; div.innerHTML = '<a href="' + l['URL'] + '" target="_blank" class="dashboard-link-content"><span class="material-icons link-icon">link</span><span>' + l['링크명'] + '</span></a>'; cDash.appendChild(div); } }); }

// [4] 버튼 연결 함수 2 (수정/관리용)
function openEditModal(type) {
  // 관리자 탭에서 이미 관리자로 로그인한 상태면 프리패스
  if (isAdminLoggedIn) {
      runMenuAction(type);
      return;
  }
  checkAuthAndRun(type);
}

// [3] 버튼 연결 함수 1 (메인 화면용)
function requestAdminAuth(actionType) {
  checkAuthAndRun(actionType);
}

// [2] 권한 체크 및 실행 진입점
function checkAuthAndRun(type) {
  // [관리자 프리패스]
  if (typeof isAdminLoggedIn !== 'undefined' && isAdminLoggedIn) {
      runMenuAction(type);
      return;
  }

  // [권한 이름 결정]
  var requiredPerm = type; 
  if (type.startsWith('dept_manage_')) {
      requiredPerm = '학교자료'; 
  }

  // [로그인된 사용자 체크]
  if (typeof currentUser !== 'undefined' && currentUser) {
      if (currentUser.permissions && currentUser.permissions.includes(requiredPerm)) {
          runMenuAction(type); 
      } else {
          showCustomAlert("사용권한이 없습니다.<br><span style='font-size:0.9rem; color:#666; display:block; margin-top:5px;'>('" + requiredPerm + "' 권한 필요)</span>");
      }
      return;
  }

  // [로그인 창 띄우기]
  var title = type + ' 권한 로그인';
  if(type === '일과운영') title = '일과운영 권한 로그인';
  if(type === '보결') title = '보결 관리 권한 로그인';
  if(type === '결재라인/위임전결') title = '결재/전결 권한 로그인';
  if(type === '일과시간표') title = '시간표 수정 권한 로그인';
  if(type === '학생현황') title = '학생현황 수정 로그인'; 
  if(type.startsWith('dept_manage_')) title = '학교 자료 관리 로그인';

  document.getElementById('modal-title').innerText = title;
  document.getElementById('modal-action-type').value = type;
  
  document.getElementById('input-id').style.display = 'block';
  document.getElementById('input-id').value = '';
  document.getElementById('input-pw').value = '';
  document.getElementById('modal-overlay').classList.remove('hidden');
  
  // [핵심] 0.1초 뒤에 아이디 입력칸으로 포커스 이동
  setTimeout(function() { document.getElementById('input-id').focus(); }, 100);
}

// ==========================================
// [각종 링크] 관리 및 입력 창 관련 함수 (전체 완전판)
// ==========================================

// 1. 링크 관리 목록 창 열기
function openLinkManager() { 
    document.getElementById('link-manage-modal').classList.remove('hidden'); 

    // 제목 설정: (X) 닫기 버튼만 추가
    var header = document.querySelector('#link-manage-modal h3') || document.querySelector('#link-manage-modal h2');
    if(header) {
        header.innerHTML = '🔗 [각종링크] 관리' +
        '<span class="material-icons modal-close-x" onclick="closeLinkManager()" title="닫기">close</span>';
    }

    // 순서 저장 버튼 주입 (테이블 위에)
    injectSortSaveButton('link-manage-modal', 'btn-sort-save-link', 'saveLinkChanges()', 'link-admin-tbody');

    renderLinkAdminTable(); 
}

// 2. 링크 관리 창 닫기
function closeLinkManager() { 
    document.getElementById('link-manage-modal').classList.add('hidden'); 
}

// 3. 링크 입력(플로팅) 창 열기
function openLinkInputForm() {
    resetLinkForm();
    document.getElementById('link-input-modal').classList.remove('hidden');
}

// 4. 링크 입력(플로팅) 창 닫기
function closeLinkInputModal() {
    document.getElementById('link-input-modal').classList.add('hidden');
}

// 5. 입력창 초기화
function resetLinkForm() { 
    document.getElementById('link-input-name').value = ''; 
    document.getElementById('link-input-url').value = ''; 
    document.getElementById('link-edit-index').value = ''; 
}

// 6. [중요] 목록 그리기 함수 (이게 빠져서 내용이 안 나왔습니다)
function renderLinkAdminTable() {
    var tbody = document.getElementById('link-admin-tbody'); 
    tbody.innerHTML = ''; 
    
    if(!globalData.links) return;

    globalData.links.forEach(function(link, idx) {
        var tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="text-align:center;">
              <span class="material-icons drag-handle">drag_handle</span>
          </td>
          <td>${link['링크명']}</td>
          <td style="font-size:0.8rem; color:#666;">${link['URL']}</td>
          <td style="text-align: center !important;"> <button class="btn-confirm" onclick="editLinkItem(${idx})" style="padding:5px 10px; font-size:0.8rem;">수정</button>
              <button class="btn-cancel" onclick="deleteLinkItem(${idx})" style="padding:5px 10px; font-size:0.8rem;">삭제</button>
          </td>`;
        tbody.appendChild(tr);
    });

    // 드래그 정렬 활성화
    enableDragSort('link-admin-tbody', function(from, to) {
        var list = globalData.links;
        var movedItem = list.splice(from, 1)[0];
        list.splice(to, 0, movedItem);
        
        renderLinkAdminTable();
        
        var btn = document.getElementById('btn-sort-save-link');
        if(btn) btn.style.display = 'block'; 
    });
}

// 7. 목록에서 [수정] 버튼 클릭 시
function editLinkItem(idx) { 
    var link = globalData.links[idx]; 
    
    // 값 채우기
    document.getElementById('link-input-name').value = link['링크명']; 
    document.getElementById('link-input-url').value = link['URL']; 
    document.getElementById('link-edit-index').value = idx; 
    
    // 입력 모달 띄우기
    document.getElementById('link-input-modal').classList.remove('hidden');
}

// 8. 저장 버튼 클릭 시
function handleLinkSubmit() {
    var name = document.getElementById('link-input-name').value; 
    var url = document.getElementById('link-input-url').value; 
    var idx = document.getElementById('link-edit-index').value;

    if(!name || !url) { showCustomAlert("링크명과 URL을 모두 입력하세요."); return; }

    // 데이터 갱신
    if(idx !== "") {
        globalData.links[idx] = { '링크명': name, 'URL': url }; 
    } else {
        if(!globalData.links) globalData.links = [];
        globalData.links.push({ '링크명': name, 'URL': url }); 
    }

    // 즉시 저장 요청
    saveLinkChanges();
}

// 9. [중요] 삭제 함수
function deleteLinkItem(idx) {
    showCustomConfirm("정말 삭제하시겠습니까?", function() {
        globalData.links.splice(idx, 1);
        saveLinkChanges();
    });
}

// 10. 실제 서버 저장 함수
function saveLinkChanges() { 
    var dataToSave = globalData.links.map(function(l) { return [l['링크명'], l['URL']]; }); 
    
    callApi('saveAllLinks', {linkArray: dataToSave})
      .then(function() { 
          showToast("저장되었습니다."); 
          
          closeLinkInputModal(); // 입력 창 닫기
          renderLinkAdminTable(); // 관리 창 갱신
          renderLinks();          // 메인 화면 갱신
          
          // 순서 저장 버튼 숨기기
          var btn = document.getElementById('btn-sort-save-link');
          if(btn) btn.style.display = 'none';
      });
}

// ==========================================
// [보결] 관리 및 입력 창 관련 함수 (통합 수정)
// ==========================================

// 1. 보결 관리 목록 창 열기
function openSubManageModal() { 
    var modal = document.getElementById('substitute-manage-modal');
    modal.classList.remove('hidden'); 
    
    // [수정] 제목에는 이제 '닫기(X)' 버튼만 추가합니다. (추가 버튼은 아래로 이동했으므로 제거)
    var header = modal.querySelector('h3') || modal.querySelector('h2');
    if(header) {
        header.innerHTML = 
        '<span style="vertical-align:middle;">🧑‍🏫 [보결] 관리</span>' +
        '<span class="material-icons modal-close-x" onclick="closeSubManageModal()" title="닫기">close</span>';
    }

    renderSubAdminTable(); 
}

// 2. 보결 관리 창 닫기
function closeSubManageModal() { 
    document.getElementById('substitute-manage-modal').classList.add('hidden'); 
}

// 3. [중요] 보결 입력(플로팅) 창 열기 (이 함수가 없어서 버튼이 안 눌렸던 것입니다!)
function openSubInputForm() {
    resetSubForm(); // 입력창 내용 초기화
    document.getElementById('substitute-input-modal').classList.remove('hidden');
}

// 4. 보결 입력(플로팅) 창 닫기
function closeSubInputModal() {
    document.getElementById('substitute-input-modal').classList.add('hidden');
}

// 5. 입력창 초기화
function resetSubForm() { 
    document.getElementById('sub-input-date').value = getYmdString(new Date()); 
    document.getElementById('sub-input-hakban').value = ''; 
    for(var i=1; i<=6; i++) document.getElementById('sub-input-p'+i).value = ''; 
    
    document.getElementById('sub-edit-index').value = ''; 
    // [추가] Old 값 초기화
    document.getElementById('sub-old-date').value = '';
    document.getElementById('sub-old-hakban').value = '';
}

// 6. 목록에서 [수정] 버튼 클릭 시
function editSubMode(row) { 
    if(typeof row === 'string') row = JSON.parse(row);

    var hakban = row['학반'] ? row['학반'] : (row['학년'] && row['반'] ? row['학년'] + '-' + row['반'] : ''); 
    
    // 값 채우기
    document.getElementById('sub-input-date').value = row['날짜']; 
    document.getElementById('sub-input-hakban').value = hakban; 
    for(var i=1; i<=6; i++) document.getElementById('sub-input-p'+i).value = row[i+'교시']; 
    
    // [추가] ★원래 날짜와 학반을 기억해둠★
    document.getElementById('sub-old-date').value = row['날짜'];
    document.getElementById('sub-old-hakban').value = hakban;
    document.getElementById('sub-edit-index').value = 'true'; // 수정 모드 플래그

    document.getElementById('substitute-input-modal').classList.remove('hidden');
}

// 7. 저장 버튼 클릭 시
function saveSubstituteData() {
    var date = document.getElementById('sub-input-date').value; 
    var hakban = document.getElementById('sub-input-hakban').value;
    
    // [추가] Old 값 가져오기
    var oldDate = document.getElementById('sub-old-date').value;
    var oldHakban = document.getElementById('sub-old-hakban').value;

    if(!date || !hakban) { showCustomAlert("날짜와 학반을 입력하세요."); return; }
    
    var dataObj = { 
        date: date, 
        class: hakban, 
        p1: document.getElementById('sub-input-p1').value, 
        p2: document.getElementById('sub-input-p2').value, 
        p3: document.getElementById('sub-input-p3').value, 
        p4: document.getElementById('sub-input-p4').value, 
        p5: document.getElementById('sub-input-p5').value, 
        p6: document.getElementById('sub-input-p6').value 
    };
    
    // [수정] 로직 분기 (수정 모드 vs 추가 모드)
    if (oldDate && oldHakban) {
        // --- 수정 모드 ---
        showCustomConfirm("보결 내용을 수정하시겠습니까?", function() {
            callApi('updateSubstituteData', {oldDate: oldDate, oldClass: oldHakban, dataObj: dataObj})
              .then(function() {
                  showToast("수정 완료 ✅");
                  closeSubInputModal();
                  loadMainData();
                  if(!document.getElementById('substitute-manage-modal').classList.contains('hidden')) {
                      setTimeout(renderSubAdminTable, 500); 
                  }
              })
              .catch(function(err) { showCustomAlert("수정 실패: " + err); });
        });
    } else {
        // --- 추가 모드 (기존 로직) ---
        showCustomConfirm("보결 내용을 저장하시겠습니까?", function() { 
            callApi('addGeneralData', {type: '보결', dataObj: dataObj})
              .then(function() { 
                  showToast("저장 완료 ✅"); 
                  closeSubInputModal(); 
                  loadMainData();       
                  if(!document.getElementById('substitute-manage-modal').classList.contains('hidden')) {
                      setTimeout(renderSubAdminTable, 500); 
                  }
              })
              .catch(function(err) { showCustomAlert("저장 실패: " + err); });
        });
    }
}

function renderSubAdminTable() {
    var tbody = document.getElementById('substitute-admin-tbody'); tbody.innerHTML = ''; if(!globalData.substitute || globalData.substitute.length === 0) { tbody.innerHTML = '<tr><td colspan="9">등록된 데이터가 없습니다.</td></tr>'; return; }
    var sortedData = globalData.substitute.slice().sort(function(a,b) { return new Date(b['날짜']) - new Date(a['날짜']); }); 
    sortedData.forEach(function(row) {
        var hakban = row['학반'] ? row['학반'] : (row['학년'] && row['반'] ? row['학년'] + '-' + row['반'] : '');
        var tr = document.createElement('tr'); tr.innerHTML = '<td>' + row['날짜'] + '</td><td>' + hakban + '</td><td>' + (row['1교시']||'') + '</td><td>' + (row['2교시']||'') + '</td><td>' + (row['3교시']||'') + '</td><td>' + (row['4교시']||'') + '</td><td>' + (row['5교시']||'') + '</td><td>' + (row['6교시']||'') + '</td>';
        var tdBtn = document.createElement('td'); tdBtn.innerHTML = "<button onclick='editSubMode(" + JSON.stringify(row) + ")' class='btn-confirm' style='padding:2px 5px;'>수정</button><button onclick=\"reqDeleteSubstitute('" + row['날짜'] + "', '" + hakban + "')\" class='btn-cancel' style='padding:2px 5px;'>삭제</button>";
        tr.appendChild(tdBtn); tbody.appendChild(tr);
    });
}

function reqDeleteSubstitute(date, cls) { 
  showCustomConfirm(date + " " + cls + " 데이터를 삭제하시겠습니까?", function() { 
      callApi('deleteSubstituteData', {dateStr: date, className: cls})
        .then(function() { showToast("삭제되었습니다."); loadMainData(); })
        .catch(function(err) { showCustomAlert("삭제 실패: " + err); });
  }); 
}

// ==========================================
// [사용자] 관리 및 플로팅 창 관련 함수 (수정됨)
// ==========================================

// 1. 권한 체크박스 생성 (모달 안으로 생성 위치 변경됨)
function renderUserPermsCheckboxes() {
    var container = document.getElementById('user-perm-container'); 
    if(!container) return; 
    container.innerHTML = '';
    
    var headers = globalData.userHeaders || [];
    headers.forEach(function(h) { 
        if(h !== '이름' && h !== '비밀번호') { 
            var wrapper = document.createElement('div');
            wrapper.style.marginBottom = '5px';
            wrapper.innerHTML = '<label style="cursor:pointer;"><input type="checkbox" class="perm-chk" value="' + h + '" style="margin-right:8px;">' + h + '</label>';
            container.appendChild(wrapper); 
        } 
    });
}

// 2. 사용자 목록 그리기
function renderUserMngTable() { 
    var tbody = document.querySelector('#user-list-table tbody'); 
    if(!tbody || !globalData.users) return; 
    tbody.innerHTML = ''; 
    
    renderUserPermsCheckboxes();

    globalData.users.forEach(function(user, idx) { 
      // 1. 권한을 배지(Badge) 형태로 만들기
      var pHtml = ''; 
      if(globalData.userHeaders) {
          globalData.userHeaders.forEach(function(h) { 
              if(h !== '이름' && h !== '비밀번호' && user[h] === 'O') { 
                  // 사용자 탭과 동일한 스타일 적용 (간격 추가)
                  pHtml += '<span class="perm-badge" style="display:inline-block; margin:2px 3px; font-size:0.8rem; padding:2px 8px;">' + h + '</span>'; 
              } 
          });
      }
      if(pHtml === '') pHtml = '<span style="color:#ccc; font-size:0.8rem;">(권한 없음)</span>';
      
      var safeName = user['이름'].replace(/'/g, "\\'");

      var tr = document.createElement('tr');
      tr.innerHTML = 
         // [수정] 이름 칸: 줄바꿈 금지(white-space:nowrap) 적용
         '<td style="white-space:nowrap; font-weight:bold;">' + user['이름'] + '</td>' +
         '<td style="font-family:monospace;">' + (user['비밀번호'] || '') + '</td>' +
         // [수정] 권한 칸: 배지 HTML 적용 및 왼쪽 정렬
         '<td style="text-align:left; line-height:1.6;">' + pHtml + '</td>' +
         '<td>' +
            '<button onclick="openUserEditMode(' + idx + ')" class="btn-confirm" style="padding:5px 10px; font-size:0.8rem; margin-right:5px;">수정</button>' +
            '<button onclick="reqDeleteUser(\'' + safeName + '\')" class="btn-danger" style="padding:5px 10px; font-size:0.8rem;">삭제</button>' +
         '</td>';
      tbody.appendChild(tr);
    }); 
}

// 3. 입력(플로팅) 창 열기 - [추가 모드]
function openUserInputForm() {
    document.getElementById('user-edit-mode-flag').value = "false"; // 추가 모드
    document.getElementById('user-input-name').value = '';
    document.getElementById('user-input-name').readOnly = false; // 이름 입력 가능
    document.getElementById('user-input-name').style.backgroundColor = 'white';
    
    document.getElementById('user-input-pw').value = '';
    
    // 체크박스 모두 해제
    var chks = document.querySelectorAll('.perm-chk'); 
    chks.forEach(function(chk) { chk.checked = false; });

    document.getElementById('user-input-modal').classList.remove('hidden');
}

// 4. 입력(플로팅) 창 열기 - [수정 모드]
function openUserEditMode(idx) {
    // [핵심 수정] 번호(idx)를 이용해 원본 데이터에서 직접 정보를 가져옵니다.
    var user = globalData.users[idx];
    if(!user) {
        showCustomAlert("사용자 정보를 찾을 수 없습니다.");
        return;
    }

    document.getElementById('user-edit-mode-flag').value = "true"; // 수정 모드
    
    var nameInput = document.getElementById('user-input-name');
    nameInput.value = user['이름'];
    nameInput.readOnly = true; // 수정 시 이름 변경 불가
    nameInput.style.backgroundColor = '#eee';
    
    document.getElementById('user-input-pw').value = user['비밀번호'];
    
    // 권한 체크박스 상태 반영
    var chks = document.querySelectorAll('.perm-chk'); 
    chks.forEach(function(chk) { 
        chk.checked = (user[chk.value] === 'O'); 
    });

    document.getElementById('user-input-modal').classList.remove('hidden');
}

// 5. 입력(플로팅) 창 닫기
function closeUserInputModal() {
    document.getElementById('user-input-modal').classList.add('hidden');
}

// 6. 체크된 권한 목록 가져오기 (내부 함수)
function getCheckedPermissions() { 
    var perms = {}; 
    var chks = document.querySelectorAll('.perm-chk'); 
    chks.forEach(function(chk) { perms[chk.value] = chk.checked; }); 
    return perms; 
}

// 7. 통합 저장 함수 (추가/수정 분기 처리)
function saveUserModalData() {
    var isEdit = (document.getElementById('user-edit-mode-flag').value === "true");
    var name = document.getElementById('user-input-name').value;
    var pw = document.getElementById('user-input-pw').value;
    
    if(!name || !pw) { showCustomAlert("이름과 비밀번호를 모두 입력하세요."); return; }

    var userData = { name: name, pw: pw, permissions: getCheckedPermissions() };

    if (isEdit) {
        // [수정]
        showCustomConfirm("[" + name + "] 정보를 수정하시겠습니까?", function() { 
            callApi('updateUser', {userData: userData})
              .then(function() { 
                  showToast("수정 완료 ✅"); 
                  closeUserInputModal(); 
                  loadMainData(); 
              })
              .catch(function(err) { showCustomAlert("실패: " + err); }); 
        });
    } else {
        // [추가]
        showCustomConfirm("[" + name + "] 사용자를 추가하시겠습니까?", function() { 
            callApi('addUser', {userData: userData})
              .then(function() { 
                  showToast("추가 완료 ✅"); 
                  closeUserInputModal(); 
                  loadMainData(); 
              })
              .catch(function(err) { showCustomAlert("실패: " + err); }); 
        });
    }
}

// 8. 사용자 삭제 함수
function reqDeleteUser(name) { 
    showCustomConfirm("[" + name + "] 사용자를 삭제하시겠습니까?", function() { 
        callApi('deleteUser', {name: name})
          .then(function() { 
              showToast("삭제 완료 🗑️"); 
              loadMainData(); 
          })
          .catch(function(err) { showCustomAlert("실패: " + err); }); 
    }); 
}


function initYearData() { var year = document.getElementById('admin-year-select').value; showCustomConfirm(year + "학년도 데이터 생성?", function() { showCustomAlert("생성 중..."); callApi('initSchoolYear', {year: parseInt(year)}).then(function() { showCustomAlert("생성 완료 ✅"); loadMainData(); }).catch(function(err) { showCustomAlert("실패: "+err); }); }); }

function saveSysConfig() { var newName = document.getElementById('admin-sys-name').value; if(!newName) return; callApi('updateConfig', {key: '시스템이름', value: newName}).then(function() { showToast("저장 완료 ✅"); }); }

function downloadExcelBackup() { if(!globalData.dailyData || globalData.dailyData.length === 0) return; try { var headers = ["날짜","요일","휴업일","행사","주요활동","담당자","비고","일과운영"]; var data = globalData.dailyData.map(function(i) { return [i['날짜'],i['요일'],i['휴업일'],i['행사'],i['주요활동'],i['담당자'],i['비고'],i['일과운영']]; }); data.unshift(headers); var ws = XLSX.utils.aoa_to_sheet(data); var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "일과자료"); var today = new Date(); var dateStr = today.getFullYear()+String(today.getMonth()+1).padStart(2,'0')+String(today.getDate()).padStart(2,'0'); XLSX.writeFile(wb, "일과자료_백업_" + dateStr + ".xlsx"); } catch(e) { showCustomAlert("오류: "+e.message); } }

function openOpModal() {
  var dateEl = document.getElementById('op-edit-date');
  if (!dateEl.value) {
      dateEl.value = getYmdString(new Date());
  }
  var targetDate = dateEl.value;
  var content = "";
  if (globalData && globalData.dailyData) {
      var dayData = globalData.dailyData.find(function(d) { return d['날짜'] === targetDate; });
      if (dayData && dayData['일과운영']) {
          content = dayData['일과운영'];
      }
  }
  var editor = document.getElementById('op-editor');
  if(editor) editor.innerHTML = content;
  document.getElementById('op-edit-modal').classList.remove('hidden');
}

function saveOperationData() {
  var date = document.getElementById('op-edit-date').value;
  var content = document.getElementById('op-editor').innerHTML;
  
  callApi('updateDailyData', {dateStr: date, colName: '일과운영', value: content})
    .then(function() {
      showToast("일과운영 저장 완료!"); 
      document.getElementById('op-edit-modal').classList.add('hidden'); loadMainData();
    });
}
function closeOpModal() { document.getElementById('op-edit-modal').classList.add('hidden'); }

function openOtherModal() {
  var content = "";
  if (globalData.additionalData) {
    var item = globalData.additionalData.find(function(row) { return row['종류'] === '기타안내사항'; });
    if (item) content = item['내용'] || "";
  }
  document.getElementById('other-editor').innerHTML = content;
  document.getElementById('other-edit-modal').classList.remove('hidden');
}

function saveOtherData() {
  var content = document.getElementById('other-editor').innerHTML;
  callApi('updateAdditionalInfo', {key: '기타안내사항', content: content})
    .then(function() {
      showToast("안내사항 저장 완료!"); 
      document.getElementById('other-edit-modal').classList.add('hidden'); loadMainData();
    });
}
function closeOtherModal() { document.getElementById('other-edit-modal').classList.add('hidden'); }

function openApprovalModal() {
  var content = "";
  if (globalData.additionalData) {
    var item = globalData.additionalData.find(function(row) { return row['종류'] === '전결규정'; });
    if (item) content = item['내용'] || "";
  }
  document.getElementById('approval-editor').innerHTML = content;
  document.getElementById('approval-edit-modal').classList.remove('hidden');
}

function saveApprovalData() {
  var content = document.getElementById('approval-editor').innerHTML;
  callApi('updateAdditionalInfo', {key: '전결규정', content: content})
    .then(function() {
      showToast("저장 완료!"); 
      document.getElementById('approval-edit-modal').classList.add('hidden'); loadMainData();
    });
}
function closeApprovalModal() { document.getElementById('approval-edit-modal').classList.add('hidden'); }

// [수정] innerHTML += 제거 및 DocumentFragment 적용
function renderAdminHolidays() { 
    var tbody = document.querySelector('#admin-holiday-table tbody'); 
    tbody.innerHTML = ''; 
    
    if(!globalData.dailyData) return; 
    
    var holidays = globalData.dailyData.filter(function(d) { return d['휴업일'] && d['휴업일'] !== '' && d['휴업일'] !== '주말'; }); 
    holidays.sort(function(a, b) { return new Date(a['날짜']) - new Date(b['날짜']); });

    if (holidays.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#999;">등록된 휴업일이 없습니다.</td></tr>';
        updateSchoolDaysCount();
        return;
    }

    // [최적화] Fragment 생성
    var docFrag = document.createDocumentFragment();

    holidays.forEach(function(h) { 
        var safeContent = escapeQuote(h['휴업일']);
        var tr = document.createElement('tr');
        
        // innerHTML += 대신, tr 하나를 만들고 내용을 채운 뒤 fragment에 넣습니다.
        tr.innerHTML = 
            '<td>' + h['날짜'] + ' <span style="font-size:0.8rem; color:#666;">(' + h['요일'] + ')</span></td>' +
            '<td>' + h['휴업일'] + '</td>' +
            '<td>' +
                '<button onclick="openHolidayEditMode(\'' + h['날짜'] + '\', \'' + safeContent + '\')" class="btn-confirm" style="padding:2px 8px; margin-right:5px;">수정</button>' +
                '<button onclick="deleteDailyData(\'' + h['날짜'] + '\', \'휴업일\')" class="btn-danger" style="padding:2px 8px;">삭제</button>' +
            '</td>';
        
        docFrag.appendChild(tr);
    }); 

    // [최적화] 한 번에 붙이기
    tbody.appendChild(docFrag);

    updateSchoolDaysCount();
}

// 2. 입력(플로팅) 창 열기 - [추가 모드]
function openHolidayInputForm() {
    document.getElementById('holiday-input-date').value = getYmdString(new Date()); // 오늘 날짜 기본
    document.getElementById('holiday-input-content').value = '';
    document.getElementById('holiday-input-modal').classList.remove('hidden');
}

// 3. 입력(플로팅) 창 열기 - [수정 모드]
function openHolidayEditMode(date, content) {
    document.getElementById('holiday-input-date').value = date;
    
    // 따옴표 복원 처리
    var decodedContent = content.replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    document.getElementById('holiday-input-content').value = decodedContent;
    
    document.getElementById('holiday-input-modal').classList.remove('hidden');
}

// 4. 입력(플로팅) 창 닫기
function closeHolidayInputModal() {
    document.getElementById('holiday-input-modal').classList.add('hidden');
}

// 5. 저장 버튼 클릭 시 (API 호출)
function saveHolidayData() {
    var date = document.getElementById('holiday-input-date').value;
    var content = document.getElementById('holiday-input-content').value;
    
    if(!date || !content) { showCustomAlert("날짜와 내용을 모두 입력하세요."); return; }
    
    showCustomConfirm("[휴업일] " + date + " : " + content + "\n저장하시겠습니까?", function() {
        callApi('updateDailyData', {dateStr: date, colName: '휴업일', value: content})
          .then(function() {
              showToast("저장 완료 ✅");
              closeHolidayInputModal(); 
              loadMainData(); // 전체 데이터 갱신 (목록 새로고침 포함)
          })
          .catch(function(err) { showCustomAlert("실패: " + err); });
    });
}

// ==========================================
// [행사] 관리 및 플로팅 창 관련 함수 (수정됨)
// ==========================================

// 1. 행사 목록 그리기
// [수정] innerHTML += 제거 및 DocumentFragment 적용
function renderAdminEvents() { 
    var tbody = document.querySelector('#admin-event-table tbody'); 
    tbody.innerHTML = ''; 
    
    if(!globalData.dailyData) return; 
    
    var events = globalData.dailyData.filter(function(d) { return d['행사'] && d['행사'] !== ''; }); 
    events.sort(function(a, b) { return new Date(a['날짜']) - new Date(b['날짜']); });

    if (events.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#999;">등록된 행사가 없습니다.</td></tr>';
        return;
    }

    // [최적화] Fragment 생성
    var docFrag = document.createDocumentFragment();

    events.forEach(function(e) { 
        var safeContent = escapeQuote(e['행사']);
        var tr = document.createElement('tr');
        
        tr.innerHTML = 
            '<td>' + e['날짜'] + ' <span style="font-size:0.8rem; color:#666;">(' + e['요일'] + ')</span></td>' +
            '<td>' + e['행사'] + '</td>' +
            '<td>' +
                '<button onclick="openEventEditMode(\'' + e['날짜'] + '\', \'' + safeContent + '\')" class="btn-confirm" style="padding:2px 8px; margin-right:5px;">수정</button>' +
                '<button onclick="deleteDailyData(\'' + e['날짜'] + '\', \'행사\')" class="btn-danger" style="padding:2px 8px;">삭제</button>' +
            '</td>';
        
        docFrag.appendChild(tr);
    }); 
    
    // [최적화] 한 번에 붙이기
    tbody.appendChild(docFrag);
}

// 2. 입력(플로팅) 창 열기 - [추가 모드]
function openEventInputForm() {
    document.getElementById('event-input-date').value = getYmdString(new Date()); 
    document.getElementById('event-input-content').value = '';
    document.getElementById('event-input-modal').classList.remove('hidden');
}

// 3. 입력(플로팅) 창 열기 - [수정 모드]
function openEventEditMode(date, content) {
    document.getElementById('event-input-date').value = date;
    
    var decodedContent = content.replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    document.getElementById('event-input-content').value = decodedContent;
    
    document.getElementById('event-input-modal').classList.remove('hidden');
}

// 4. 입력(플로팅) 창 닫기
function closeEventInputModal() {
    document.getElementById('event-input-modal').classList.add('hidden');
}

// 5. 저장 버튼 클릭 시
function saveEventData() {
    var date = document.getElementById('event-input-date').value;
    var content = document.getElementById('event-input-content').value;
    
    if(!date || !content) { showCustomAlert("날짜와 내용을 모두 입력하세요."); return; }
    
    showCustomConfirm("[행사] " + date + " : " + content + "\n저장하시겠습니까?", function() {
        callApi('updateDailyData', {dateStr: date, colName: '행사', value: content})
          .then(function() {
              showToast("저장 완료 ✅");
              closeEventInputModal(); 
              loadMainData(); // 전체 데이터 갱신
          })
          .catch(function(err) { showCustomAlert("실패: " + err); });
    });
}

function editDailyDataInline(type, date, content) {
    var dateId = type === '휴업일' ? 'holiday-date' : 'event-date';
    var contentId = type === '휴업일' ? 'holiday-content' : 'event-content';
    var btnAddId = type === '휴업일' ? 'btn-add-holiday' : 'btn-add-event';
    var btnCancelId = type === '휴업일' ? 'btn-cancel-holiday' : 'btn-cancel-event';

    var decodedContent = content.replace(/&quot;/g, '"').replace(/&apos;/g, "'");

    document.getElementById(dateId).value = date;
    document.getElementById(contentId).value = decodedContent;
    
    document.getElementById(btnAddId).innerText = "수정 저장";
    document.getElementById(btnCancelId).style.display = 'inline-block';
    
    var panelId = type === '휴업일' ? 'admin-holiday' : 'admin-event';
    document.querySelector('#' + panelId + ' .admin-panel-wide').scrollIntoView({ behavior: 'smooth' });
}

function resetDailyDataForm(type) {
    var dateId = type === '휴업일' ? 'holiday-date' : 'event-date';
    var contentId = type === '휴업일' ? 'holiday-content' : 'event-content';
    var btnAddId = type === '휴업일' ? 'btn-add-holiday' : 'btn-add-event';
    var btnCancelId = type === '휴업일' ? 'btn-cancel-holiday' : 'btn-cancel-event';
    
    document.getElementById(dateId).value = '';
    document.getElementById(contentId).value = '';
    document.getElementById(btnAddId).innerText = "추가/수정";
    document.getElementById(btnCancelId).style.display = 'none';
}

function renderAdminView() {
    // 1. 기본 설정 탭
    if (globalData.config && globalData.config['시스템이름']) {
        document.getElementById('admin-sys-name').value = globalData.config['시스템이름'];
    }
    
    // 관리자 화면에 등록된 로고 미리보기 표시
    var previewArea = document.getElementById('admin-logo-preview-area');
    var previewImg = document.getElementById('admin-logo-preview');
    
    if (globalData.config && globalData.config['학교마크']) {
        previewImg.src = globalData.config['학교마크'];
        previewArea.classList.remove('hidden');
    } else {
        previewArea.classList.add('hidden');
        previewImg.src = '';
    }

    // 학년도 데이터 관리 (2025 ~ 2040)
    var yearSelect = document.getElementById('admin-year-select');
    yearSelect.innerHTML = '';
    
    var defaultYear = new Date().getFullYear();
    if (globalData.config && globalData.config['학년도']) {
        defaultYear = parseInt(globalData.config['학년도']);
    } else if (globalData.dailyData && globalData.dailyData.length > 0) {
        var firstDate = new Date(globalData.dailyData[0]['날짜']);
        if (!isNaN(firstDate.getFullYear())) defaultYear = firstDate.getFullYear();
    }

    for(var y = 2025; y <= 2040; y++) {
        var opt = document.createElement('option'); 
        opt.value = y; 
        opt.innerText = y + "학년도";
        if (y === defaultYear) opt.selected = true;
        yearSelect.appendChild(opt);
    }
    
    renderAdminHolidays();
    renderAdminEvents();
    renderUserMngTable();
    if(typeof renderSchoolDeptAdminTable === 'function') {
        renderSchoolDeptAdminTable(); 
    }
}

function switchAdminSubTab(subId) {
    document.querySelectorAll('.admin-sub-content').forEach(function(el) { el.classList.remove('active'); });
    document.querySelectorAll('.sub-tab-btn').forEach(function(el) { el.classList.remove('active'); });
    document.getElementById(subId).classList.add('active');
    var buttons = document.querySelectorAll('.sub-tab-btn');
    buttons.forEach(function(btn) { if(btn.getAttribute('onclick').includes(subId)) btn.classList.add('active'); });
    var originalSwitchAdminSubTab = switchAdminSubTab;
    switchAdminSubTab = function(subId) {
        originalSwitchAdminSubTab(subId); // 기존 탭 전환 수행
        if (subId === 'admin-school-dept') {
            renderSchoolDeptAdminTable(); // 학교자료 탭이면 목록 그리기
        }
    };
}

// [변경] 행사/휴업일 저장
function addDailyData(type) {
    var dateId = type === '휴업일' ? 'holiday-date' : 'event-date';
    var contentId = type === '휴업일' ? 'holiday-content' : 'event-content';
    
    var date = document.getElementById(dateId).value;
    var content = document.getElementById(contentId).value;
    
    if(!date || !content) { showCustomAlert("날짜와 내용을 입력하세요."); return; }
    
    showCustomConfirm("[" + type + "] " + date + " : " + content + " 저장하시겠습니까?", function() {
        callApi('updateDailyData', {dateStr: date, colName: type, value: content})
          .then(function() {
              showToast("저장 완료 ✅");
              resetDailyDataForm(type); 
              loadMainData();
          })
          .catch(function(err) { showCustomAlert("실패: " + err); });
    });
}

// [변경] 행사/휴업일 삭제
function deleteDailyData(date, type) {
     showCustomConfirm(date + " [" + type + "] 내용을 삭제하시겠습니까?", function() {
        // [수정] 행 삭제(deleteGeneralData)가 아니라, 내용을 빈칸으로 업데이트(updateDailyData) 해야 함
        callApi('updateDailyData', {dateStr: date, colName: type, value: ''})
          .then(function() {
              showToast("삭제 완료 🗑️");
              loadMainData(); // 화면 갱신
          })
          .catch(function(err) { showCustomAlert("실패: " + err); });
    });
}

function openGeneralInputForm(type) {
    document.getElementById('general-input-title').innerText = type + ' 추가';
    var form = document.getElementById('general-input-form');
    form.innerHTML = '';
    form.dataset.type = type; 
    
    if(type === '학교자료') {
        form.innerHTML = '<label>부서</label><input type="text" id="gen-dept" class="full-width"><label>제목</label><input type="text" id="gen-title" class="full-width"><label>바로가기(URL)</label><input type="text" id="gen-link" class="full-width" placeholder="https://...">';
    }
    document.getElementById('general-input-modal').classList.remove('hidden');
}

// [변경] 일반 데이터 저장 (학교자료 등)
function submitGeneralData() {
    var type = document.getElementById('general-input-form').dataset.type;
    var dataObj = {};
    if(type === '학교자료') {
        dataObj = { dept: document.getElementById('gen-dept').value, title: document.getElementById('gen-title').value, link: document.getElementById('gen-link').value };
        if(!dataObj.title) return;
    }
    showCustomConfirm(type + " 데이터를 저장하시겠습니까?", function() {
        callApi('addGeneralData', {type: type, dataObj: dataObj})
          .then(function() {
             showToast("저장 완료 ✅");
             document.getElementById('general-input-modal').classList.add('hidden');
             loadMainData();
          })
          .catch(function(err) { showCustomAlert("실패: "+err); });
    });
}

function closeGeneralModal() { document.getElementById('general-input-modal').classList.add('hidden'); }

// [변경] 일반 데이터 삭제
function reqDeleteGeneralData(type, keyVal) {
    showCustomConfirm("삭제하시겠습니까?", function() {
        var keyIdx = 0; if(type === '학교자료') keyIdx = 0; 
        callApi('deleteGeneralData', {type: type, keyIndex: keyIdx, keyVal: keyVal})
          .then(function() {
             showToast("삭제 완료 🗑️");
             loadMainData();
          })
          .catch(function(err) { showCustomAlert("실패: "+err); });
    });
}

// 학교자료 관리
function renderSchoolDeptAdminTable() {
    var tbody = document.getElementById('admin-school-dept-tbody');
    tbody.innerHTML = '';
    
    // [★추가] 순서 저장 버튼을 테이블 바로 위에 생성 (각종 링크와 동일한 스타일)
    // 파라미터: (컨테이너ID, 버튼ID, 실행함수, 테이블바디ID)
    injectSortSaveButton('admin-school-dept', 'btn-sort-save-dept-main', 'saveSchoolDeptOrderAction()', 'admin-school-dept-tbody');

    var list = globalData.schoolData || [];
    
    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="color:#999;">등록된 부서가 없습니다.</td></tr>';
        return;
    }

    list.forEach(function(row, idx) {
        var name = row['부서'];
        if (!name) return; 

        var tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align:center;">
                <span class="material-icons drag-handle">drag_handle</span>
            </td>
            <td style="text-align:left; padding-left:20px; font-weight:bold;">${name}</td>
            <td>
                <button class="btn-confirm" onclick="openSchoolDeptEditMode('${name}')" style="padding:5px 10px; font-size:0.8rem;">수정</button>
                <button class="btn-danger" onclick="deleteSchoolDeptAction('${name}')" style="padding:5px 10px; font-size:0.8rem;">삭제</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    // 드래그 정렬 활성화
    enableDragSort('admin-school-dept-tbody', function(from, to) {
        // 화면상에서 순서가 바뀌면 저장 버튼 표시
        var btn = document.getElementById('btn-sort-save-dept-main');
        if(btn) btn.style.display = 'block'; // 버튼 보이기
        
        // 데이터 배열 순서도 임시로 바꿔둠
        var movedItem = globalData.schoolData.splice(from, 1)[0];
        globalData.schoolData.splice(to, 0, movedItem);
    });
}

// 3. 입력창 열기 (추가 모드)
function openSchoolDeptInputForm() {
    document.getElementById('school-dept-edit-mode').value = "false";
    document.getElementById('school-dept-input-name').value = '';
    document.getElementById('school-dept-input-modal').classList.remove('hidden');
}

// 4. 입력창 열기 (수정 모드)
function openSchoolDeptEditMode(name) {
    document.getElementById('school-dept-edit-mode').value = "true";
    document.getElementById('school-dept-old-name').value = name;
    document.getElementById('school-dept-input-name').value = name;
    document.getElementById('school-dept-input-modal').classList.remove('hidden');
}

// 5. 입력창 닫기
function closeSchoolDeptInputModal() {
    document.getElementById('school-dept-input-modal').classList.add('hidden');
}

// 6. 저장 (추가/수정 분기)
function saveSchoolDeptData() {
    var isEdit = (document.getElementById('school-dept-edit-mode').value === "true");
    var name = document.getElementById('school-dept-input-name').value.trim();
    var oldName = document.getElementById('school-dept-old-name').value;

    if (!name) { showCustomAlert("부서명을 입력하세요."); return; }

    if (isEdit) {
        // [수정]
        // 기존 updateDepartmentName 함수 활용 (시트명 변경 로직이 이미 들어있음)
        // deptNum을 찾아야 함
        var idx = globalData.schoolData.findIndex(function(r) { return r['부서'] === oldName; });
        if (idx === -1) { showCustomAlert("오류: 원본 데이터를 찾을 수 없습니다."); return; }

        showCustomConfirm("'" + oldName + "' → '" + name + "'\n수정하시겠습니까?\n(시트 이름도 변경됩니다)", function() {
            callApi('updateDepartmentName', {deptNum: idx + 1, newName: name}) // deptNum은 1부터 시작
            .then(function() {
                showToast("수정 완료 ✅");
                closeSchoolDeptInputModal();
                loadMainData(); // 전체 데이터 갱신
            })
            .catch(function(err) { showCustomAlert("수정 실패: " + err); });
        });

    } else {
        // [추가]
        showCustomConfirm("'" + name + "' 부서를 추가하시겠습니까?\n(새 시트가 생성됩니다)", function() {
            callApi('addSchoolDept', {name: name}) // Code.gs에 새로 만든 함수 호출
            .then(function() {
                showToast("추가 완료 ✅");
                closeSchoolDeptInputModal();
                loadMainData();
            })
            .catch(function(err) { showCustomAlert("추가 실패: " + err); });
        });
    }
}

// 7. 삭제
function deleteSchoolDeptAction(name) {
    showCustomConfirm("정말 '" + name + "' 부서를 삭제하시겠습니까?\n⚠️ 연결된 시트도 영구 삭제됩니다!", function() {
        callApi('deleteSchoolDept', {name: name}) // Code.gs에 새로 만든 함수 호출
        .then(function() {
            showToast("삭제 완료 🗑️");
            loadMainData();
        })
        .catch(function(err) { showCustomAlert("삭제 실패: " + err); });
    });
}

// 8. 순서 저장
function saveSchoolDeptOrderAction() {
    // globalData.schoolData는 드래그할 때 이미 순서가 바뀌어 있음
    var nameList = globalData.schoolData.map(function(row) { return row['부서']; });
    
    showCustomConfirm("변경된 순서를 저장하시겠습니까?", function() {
        callApi('saveSchoolDeptOrder', {nameList: nameList}) // Code.gs에 새로 만든 함수 호출
        .then(function() {
            showToast("순서 저장 완료 ✅");
            document.getElementById('btn-sort-save-dept-main').style.display = 'none';
            loadMainData();
        })
        .catch(function(err) { showCustomAlert("순서 저장 실패: " + err); });
    });
}



function openMonthlyEditModal() {
    currentEditMonth = new Date(); 
    renderMonthlyEditTable();
    document.getElementById('monthly-edit-modal').classList.remove('hidden');
}
function closeMonthlyEditModal() { document.getElementById('monthly-edit-modal').classList.add('hidden'); loadMainData(); }
function changeEditMonth(offset) {
    currentEditMonth.setMonth(currentEditMonth.getMonth() + offset);
    renderMonthlyEditTable();
}
function renderMonthlyEditTable() {
    var tbody = document.getElementById('monthly-edit-tbody'); 
    tbody.innerHTML = '';
    
    var year = currentEditMonth.getFullYear();
    var month = currentEditMonth.getMonth() + 1;
    document.getElementById('monthly-edit-title').innerText = year + '년 ' + String(month).padStart(2,'0') + '월';
    
    var lastDay = new Date(year, month, 0).getDate();
    var days = ['일','월','화','수','목','금','토'];
    
    // [스타일 정의]
    // 1. 위쪽 정렬(vertical-align: top)
    var tdStyle = 'vertical-align: top; padding: 10px 5px;'; 
    
    // 2. 입력창 스타일: 크기 조절 막기(resize:none), 자동 높이(overflow:hidden), 기본 높이 설정
    var areaStyle = 'overflow:hidden; resize:none; border:1px solid #ccc; border-radius:4px; padding:8px; width:100%; box-sizing:border-box; line-height:1.4; min-height:38px;';
    
    for(var d=1; d<=lastDay; d++) {
        var dateStr = year + '-' + String(month).padStart(2,'0') + '-' + String(d).padStart(2,'0');
        var dateObj = new Date(year, month-1, d);
        var dayLabel = days[dateObj.getDay()];
        
        var rowData = {};
        if(globalData.dailyData) { 
            rowData = globalData.dailyData.find(function(r) { return r['날짜'] === dateStr; }) || {}; 
        }
        
        var tr = document.createElement('tr');
        if(dayLabel === '일' || (rowData['휴업일'] && rowData['휴업일'] !== '주말')) {
            tr.style.backgroundColor = '#FFF5F5';
        } else if(dayLabel === '토') {
            tr.style.backgroundColor = '#F0F8FF';
        }

        tr.innerHTML = 
            '<td style="' + tdStyle + '">' +
                '<input type="text" class="input-cell m-date" value="' + dateStr + '" readonly style="font-weight:bold; color:#555; border:none; background:transparent; width:100%; text-align:center;">' +
                '<div style="font-size:0.8rem; color:#888; text-align:center;">' + dayLabel + '요일</div>' +
            '</td>' +
            '<td style="' + tdStyle + '"><textarea class="input-cell text-left m-event" rows="1" oninput="handleMonthlyInput(this)" style="' + areaStyle + '">' + (rowData['행사'] || '') + '</textarea></td>' +
            '<td style="' + tdStyle + '"><textarea class="input-cell text-left m-activity" rows="1" oninput="handleMonthlyInput(this)" style="' + areaStyle + '">' + (rowData['주요활동'] || '') + '</textarea></td>' +
            '<td style="' + tdStyle + '"><textarea class="input-cell text-left m-person" rows="1" oninput="handleMonthlyInput(this)" style="' + areaStyle + '">' + (rowData['담당자'] || '') + '</textarea></td>' + 
            '<td style="' + tdStyle + '"><textarea class="input-cell text-left m-note" rows="1" oninput="handleMonthlyInput(this)" style="' + areaStyle + '">' + (rowData['비고'] || '') + '</textarea></td>';
            
        tbody.appendChild(tr);
    }

    // 0.05초 뒤에 높이를 한꺼번에 재계산하여 내용에 맞게 늘리기
    setTimeout(function() {
        var allTextareas = tbody.querySelectorAll('textarea');
        allTextareas.forEach(function(t) {
            autoResize(t); 
        });
    }, 50);
}
// [변경] 월중행사 일괄 저장
function saveMonthlyBulkAction() {
    var tbody = document.getElementById('monthly-edit-tbody'); var rows = tbody.querySelectorAll('tr'); var dataList = [];
    rows.forEach(function(tr) { dataList.push({ date: tr.querySelector('.m-date').value, activity: tr.querySelector('.m-activity').value, person: tr.querySelector('.m-person').value, note: tr.querySelector('.m-note').value }); });
    showCustomConfirm("현재 화면의 내용을 일괄 저장하시겠습니까?", function() { 
        callApi('saveMonthlyBulk', {dataList: dataList}).then(function() { showToast("저장 완료 ✅"); }); 
    });
}

function makeDraggable(elmnt) {
  var pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  var header = document.getElementById("dept-modal-title"); 

  if (header) {
    header.onmousedown = dragMouseDown;
  }

  function dragMouseDown(e) {
    e = e || window.event;
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e = e || window.event;
    e.preventDefault();
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    elmnt.style.top = (elmnt.offsetTop - pos2) + "px";
    elmnt.style.left = (elmnt.offsetLeft - pos1) + "px";
    elmnt.style.transform = "none"; 
  }

  function closeDragElement() {
    document.onmouseup = null;
    document.onmousemove = null;
  }
}

// [변경] 부서 이름 변경
function saveDeptNameChange() {
  var deptNum = document.getElementById('dept-edit-num').value;
  var newName = document.getElementById('dept-name-setting').value;
  
  if (!newName) {
    showCustomAlert("부서 이름을 입력해주세요.");
    return;
  }

  showCustomConfirm('"' + newName + '"(으)로 이름을 변경하시겠습니까?', function() {
      callApi('updateDepartmentName', {deptNum: parseInt(deptNum), newName: newName})
        .then(function() {
            showToast("부서 이름이 변경되었습니다. ✅");
            loadMainData();
            document.getElementById('dept-link-modal').classList.add('hidden');
        })
        .catch(function(err) { showCustomAlert("변경 실패: " + err); });
  });
}

// [변경] 로고 업로드
function uploadLogoAction() {
  var fileInput = document.getElementById('logo-upload-input');
  if (fileInput.files.length === 0) {
      showCustomAlert("업로드할 PNG 파일을 선택해주세요.");
      return;
  }
  
  var file = fileInput.files[0];
  if (file.type !== 'image/png') {
      showCustomAlert("배경이 투명한 PNG 파일만 가능합니다.");
      return;
  }
  
  var reader = new FileReader();
  reader.onload = function(e) {
      var data = e.target.result.split(',')[1];
      
      showToast("업로드 중... ");
      
      callApi('saveSchoolLogo', {data: data, filename: file.name})
        .then(function(res) {
            showToast("마크 등록 완료 ✅ 새로 접속하세요!");
            if(!globalData.config) globalData.config = {};
            globalData.config['학교마크'] = res.url;
            
            var logoImg = document.getElementById('header-school-logo');
            logoImg.src = res.url; 
            logoImg.classList.remove('hidden');
            
            renderAdminView(); 
            document.getElementById('logo-upload-input').value = ''; 
        })
        .catch(function(err) { showCustomAlert("업로드 실패: " + err); });
  };
  reader.readAsDataURL(file);
}

// [변경] 로고 삭제
function deleteLogoAction() {
  showCustomConfirm("등록된 학교 마크를 삭제하시겠습니까?", function() {
      callApi('deleteSchoolLogo')
        .then(function() {
            showToast("삭제되었습니다.");
            if(globalData.config) globalData.config['학교마크'] = '';
            document.getElementById('header-school-logo').classList.add('hidden');
            renderAdminView();
        })
        .catch(function(err) { showCustomAlert("삭제 실패: " + err); });
  });
}

// 에디터 서식 기능
function formatDoc(cmd, value) { execCmd(cmd, value); var editor = document.getElementById('op-editor'); if(editor) editor.focus(); }
function formatOtherDoc(cmd, value) { execCmd(cmd, value); var editor = document.getElementById('other-editor'); if(editor) editor.focus(); }
function formatApprovalDoc(cmd, value) { execCmd(cmd, value); var editor = document.getElementById('approval-editor'); if(editor) editor.focus(); }

function execCmd(cmd, value) {
  if (cmd === 'createLink') {
      var sel = window.getSelection();
      if (sel.rangeCount > 0) {
          savedRange = sel.getRangeAt(0);
      } else {
          savedRange = null;
      }

      var input = document.getElementById('link-insert-input');
      if(input) input.value = 'http://';
      var modal = document.getElementById('link-insert-modal');
      if(modal) {
          modal.classList.remove('hidden');
          if(input) input.focus();
      }
  } else {
      document.execCommand(cmd, false, value);
  }
}

function confirmLinkInsert() {
    var url = document.getElementById('link-insert-input').value;
    closeLinkInsertModal();

    if (url && savedRange) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
        document.execCommand('createLink', false, url);
    }
}
function closeLinkInsertModal() { document.getElementById('link-insert-modal').classList.add('hidden'); }

// 엑셀 다운로드 (변경 없음 - 클라이언트 라이브러리 사용)
function downloadMonthlyExcel() {
    if(!globalData.dailyData) { showCustomAlert("데이터가 없습니다."); return; }

    var targetDate = (typeof currentMonthlyViewDate !== 'undefined') ? currentMonthlyViewDate : new Date();
    var year = targetDate.getFullYear();
    var month = targetDate.getMonth() + 1;
    var targetMonthStr = year + '-' + String(month).padStart(2, '0');

    // 1. 데이터 필터링
    var monthlyData = globalData.dailyData.filter(function(r) { 
        return r['날짜'] && r['날짜'].startsWith(targetMonthStr); 
    }).sort(function(a, b) { return a['날짜'] < b['날짜'] ? -1 : 1; });

    if (monthlyData.length === 0) { showCustomAlert("다운로드할 데이터가 없습니다."); return; }

    // 수업일수 및 누계 계산
    var schoolDaysCount = monthlyData.filter(function(row) {
        return !row['휴업일'] || row['휴업일'].trim() === "";
    }).length;

    var schoolYear = (month >= 3) ? year : year - 1; 
    var startDateStr = schoolYear + "-03-01";        
    var endDateStr = targetMonthStr + "-31";        

    var cumulativeDays = globalData.dailyData.filter(function(row) {
        var d = row['날짜'];
        if (d >= startDateStr && d <= endDateStr) {
            return !row['휴업일'] || row['휴업일'].trim() === "";
        }
        return false;
    }).length;

    var wb = XLSX.utils.book_new();
    var ws_data = [];
    var rowHeights = []; 
    var merges = [];

    // [스타일 정의]
    var borderAll = {
        top: { style: "thin", color: { rgb: "000000" } },
        bottom: { style: "thin", color: { rgb: "000000" } },
        left: { style: "thin", color: { rgb: "000000" } },
        right: { style: "thin", color: { rgb: "000000" } }
    };

    // 1. 제목 행
    ws_data.push([{
        v: month + "월 교육계획",
        s: { font: { sz: 24, bold: true, name: "맑은 고딕" }, alignment: { horizontal: "center", vertical: "center" } }
    }, "", "", "", ""]);
    rowHeights.push({ hpt: 45 });
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } });

    // 2. 부제목 행
    var schoolName = "초등학교"; 
    var subTitleStyle = { font: { name: "맑은 고딕", sz: 10 }, alignment: { vertical: "bottom" }, border: { bottom: { style: "thin" } } };
    
    ws_data.push([
        { v: schoolYear + "학년도", s: Object.assign({}, subTitleStyle, { font: { sz: 10, bold: true, name: "맑은 고딕" }, alignment: { horizontal: "left", vertical: "bottom" } }) },
        "", 
        { v: "수업일수: " + schoolDaysCount + "일          누계: " + cumulativeDays + "일", s: Object.assign({}, subTitleStyle, { alignment: { horizontal: "center", vertical: "bottom" } }) },
        "", 
        { v: "초등학교", s: Object.assign({}, subTitleStyle, { font: { sz: 10, bold: true, name: "맑은 고딕" }, alignment: { horizontal: "right", vertical: "bottom" } }) } 
    ]);
    rowHeights.push({ hpt: 25 });
    merges.push({ s: { r: 1, c: 2 }, e: { r: 1, c: 3 } });

    // 3. 헤더
    var headerStyle = { 
        font: { bold: true, name: "맑은 고딕", sz: 11 }, 
        alignment: { horizontal: "center", vertical: "center" }, 
        border: borderAll,
        fill: { fgColor: { rgb: "F2F2F2" } }
    };
    ws_data.push([
        { v: "날짜", s: headerStyle },
        { v: "행사", s: headerStyle },
        { v: "주요활동", s: headerStyle },
        { v: "담당", s: headerStyle },
        { v: "비고", s: headerStyle }
    ]);
    rowHeights.push({ hpt: 30 });

    // 4. 데이터 본문
    monthlyData.forEach(function(row) {
        var dateParts = row['날짜'].split('-');
        var dayLabel = row['요일']; 
        var dateStr = parseInt(dateParts[1]) + "." + parseInt(dateParts[2]) + ".(" + dayLabel + ")";

        var fontColor = "000000"; 
        if (row['요일'] === '토') fontColor = "0000FF"; 
        else if (row['요일'] === '일' || (row['휴업일'] && row['휴업일'] !== '주말')) fontColor = "FF0000"; 

        var baseFont = { name: "맑은 고딕", sz: 10, color: { rgb: fontColor } };

        // [스타일 1] 가운데 정렬 + 세로 중앙 (날짜, 행사)
        var centerMiddleStyle = {
            font: baseFont,
            alignment: { horizontal: "center", vertical: "center", wrapText: true }, 
            border: borderAll
        };

        // [스타일 2] 왼쪽 정렬 + 세로 위쪽 (주요활동, 비고) ★ vertical: top
        var leftTopStyle = {
            font: baseFont,
            alignment: { horizontal: "left", vertical: "top", wrapText: true, indent: 1 }, 
            border: borderAll
        };

        // [스타일 3] 가운데 정렬 + 세로 위쪽 (담당자) ★ vertical: top
        var centerTopStyle = {
            font: baseFont,
            alignment: { horizontal: "center", vertical: "top", wrapText: true }, 
            border: borderAll
        };

        var activity = row['주요활동'] ? String(row['주요활동']).replace(/\n/g, "\r\n") : '';
        var person = row['담당자'] ? String(row['담당자']).replace(/\n/g, "\r\n") : '';
        var note = row['비고'] ? String(row['비고']).replace(/\n/g, "\r\n") : '';
        var eventContent = row['행사'] || '';
        
        ws_data.push([
            { v: dateStr, s: centerMiddleStyle },      // 날짜: 중앙
            { v: eventContent, s: centerMiddleStyle }, // 행사: 중앙
            { v: activity, s: leftTopStyle },          // 주요활동: 왼쪽 상단
            { v: person, s: centerTopStyle },          // 담당: 가운데 상단
            { v: note, s: leftTopStyle }               // 비고: 왼쪽 상단
        ]);

        // 행 높이 계산
        var maxLines = 1;
        if (activity) {
            var lines = activity.split('\r\n').length;
            activity.split('\r\n').forEach(function(line) { 
                if(line.length > 25) lines += Math.floor(line.length/25); 
            });
            if(lines > maxLines) maxLines = lines;
        }
        [person, note, eventContent].forEach(function(txt) {
            if(txt) {
                var lines = txt.split('\r\n').length;
                if(txt.length > 10) lines += Math.floor(txt.length/10); 
                if(lines > maxLines) maxLines = lines;
            }
        });
        
        // 상단 정렬이므로 위아래 여백을 조금 더 넉넉하게 (8 + 줄당 15)
        rowHeights.push({ hpt: 8 + (maxLines * 15) });
    });

    var ws = XLSX.utils.aoa_to_sheet(ws_data);

    // 열 너비 설정
    ws['!cols'] = [ 
        { wch: 10 },  // 날짜
        { wch: 12 },  // 행사
        { wch: 45 },  // 주요활동
        { wch: 8 },   // 담당
        { wch: 12 }   // 비고
    ];
    
    ws['!rows'] = rowHeights;
    ws['!merges'] = merges;

    // 인쇄 설정
    ws['!pageSetup'] = {
        paperSize: 9,             
        orientation: 'landscape', 
        fitToWidth: 1,            
        fitToHeight: 0,           
        scale: null               
    };
    
    ws['!margins'] = {
        left: 0.5, right: 0.25, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2
    };

    ws['!printOptions'] = {
        horizontalCentered: true, 
        verticalCentered: false   
    };
    
    XLSX.utils.book_append_sheet(wb, ws, month + "월");
    XLSX.writeFile(wb, "월중행사_" + targetMonthStr + ".xlsx");
}
function getBorder() {
    return {
        top: { style: "thin", color: { rgb: "000000" } },
        bottom: { style: "thin", color: { rgb: "000000" } },
        left: { style: "thin", color: { rgb: "000000" } },
        right: { style: "thin", color: { rgb: "000000" } }
    };
}

function loadOpDataForSelectedDate() {
    var dateEl = document.getElementById('op-edit-date');
    var targetDate = dateEl.value;
    var content = ""; 

    if (globalData && globalData.dailyData) {
        var dayData = globalData.dailyData.find(function(d) { return d['날짜'] === targetDate; });
        if (dayData && dayData['일과운영']) {
            content = dayData['일과운영'];
        }
    }
    document.getElementById('op-editor').innerHTML = content;
}

// [추가] 캐시 재생성 버튼 동작
function actionRefreshCache() {
    showCustomConfirm("캐시를 재생성하시겠습니까?\n(시트에서 수정한 내용이 반영됩니다)", function() {
        callApi('refreshCacheManually')
            .then(function() {
                showToast("캐시 갱신 완료! ✅\n화면을 새로고침합니다.");
                loadMainData(); // 화면 즉시 갱신
            })
            .catch(function(err) {
                showCustomAlert("갱신 실패: " + err);
            });
    });
}

// ==========================================
// [엑셀 일괄 처리] 다운로드 및 업로드 기능
// ==========================================

// 1. 엑셀 다운로드 (양식 생성)
function downloadExcelTemplate(type) {
    if (typeof XLSX === 'undefined') {
        showCustomAlert("엑셀 라이브러리가 로드되지 않았습니다. 새로고침 해주세요.");
        return;
    }

    var wb = XLSX.utils.book_new();
    var ws_data = [];
    var fileName = "";

    if (type === '휴업일') {
        ws_data.push(["날짜", "휴업일"]); 
        if (globalData.dailyData) {
            globalData.dailyData.forEach(function(r) {
                ws_data.push([r['날짜'], r['휴업일'] || '']);
            });
        }
        fileName = "휴업일_일괄수정.xlsx";
    } 
    else if (type === '행사') {
        ws_data.push(["날짜", "행사"]);
        if (globalData.dailyData) {
            globalData.dailyData.forEach(function(r) {
                ws_data.push([r['날짜'], r['행사'] || '']);
            });
        }
        fileName = "행사_일괄수정.xlsx";
    }
    else if (type === '사용자') {
        // 사용자 데이터는 전체 컬럼 포함
        var headers = globalData.userHeaders || ["이름", "비밀번호", "월중행사", "학교자료", "사이트/계정", "학생현황"];
        ws_data.push(headers);
        if (globalData.users) {
            globalData.users.forEach(function(u) {
                var row = [];
                headers.forEach(function(h) { row.push(u[h] || ''); });
                ws_data.push(row);
            });
        }
        fileName = "사용자_전체_목록.xlsx";
    }

    var ws = XLSX.utils.aoa_to_sheet(ws_data);
    ws['!cols'] = [{wch:15}, {wch:30}, {wch:10}, {wch:10}, {wch:10}, {wch:10}];
    XLSX.utils.book_append_sheet(wb, ws, "데이터");
    XLSX.writeFile(wb, fileName);
}

// 2. 파일 선택 트리거
function triggerExcelUpload(type) {
    document.getElementById('excel-upload-' + type).click();
}

// 3. 파일 읽기 및 처리
function handleExcelFile(input, type) {
    var file = input.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function(e) {
        var data = new Uint8Array(e.target.result);
        var workbook = XLSX.read(data, {type: 'array'});
        var firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        
        // 엑셀 -> JSON 변환
        var jsonData = XLSX.utils.sheet_to_json(firstSheet, { defval: "" });
        
        processUploadedData(type, jsonData);
        input.value = ''; // 초기화
    };
    reader.readAsArrayBuffer(file);
}

// 4. 서버 전송
function processUploadedData(type, jsonData) {
    if (jsonData.length === 0) {
        showCustomAlert("업로드할 데이터가 없습니다.");
        return;
    }

    var opCode = "";
    var confirmMsg = "";

    if (type === '휴업일') {
        opCode = 'saveBulkHolidaysExcel';
        confirmMsg = "엑셀 내용으로 '휴업일'을 일괄 수정하시겠습니까?";
    } else if (type === '행사') {
        opCode = 'saveBulkEventsExcel';
        confirmMsg = "엑셀 내용으로 '행사'를 일괄 수정하시겠습니까?";
    } else if (type === '사용자') {
        opCode = 'saveBulkUsersExcel';
        confirmMsg = "⚠️ 주의: 기존 사용자 목록이 모두 삭제되고\n엑셀 내용으로 교체됩니다.\n진행하시겠습니까?";
    }

    showCustomConfirm(confirmMsg, function() {
        callApi(opCode, { dataList: jsonData })
            .then(function() {
                showToast("일괄 처리 완료! ✅\n화면을 새로고침합니다.");
                loadMainData();
            })
            .catch(function(err) {
                showCustomAlert("업로드 실패: " + err);
            });
    });
}

// [javascript.html] 테이블 드래그 정렬 공용 함수 (필수)
function enableDragSort(tbodyId, onUpdate) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;

    const rows = tbody.querySelectorAll('tr');
    
    rows.forEach((row, index) => {
        row.setAttribute('draggable', 'true'); // 드래그 가능 속성 부여
        row.classList.add('draggable-row');
        
        // 드래그 핸들 찾기 (핸들을 잡아야만 드래그 가능하게 하려면 아래 로직 추가 가능)
        // 여기서는 행 전체를 드래그 가능하게 처리하되, 시각적으로 핸들을 보여줌

        row.addEventListener('dragstart', function(e) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", index); // 현재 위치 저장
            row.classList.add('dragging');
        });

        row.addEventListener('dragend', function() {
            row.classList.remove('dragging');
            tbody.querySelectorAll('tr').forEach(r => r.classList.remove('dragging'));
        });

        row.addEventListener('dragover', function(e) {
            e.preventDefault();
            const draggingRow = tbody.querySelector('.dragging');
            if (this !== draggingRow) {
                // 시각적 피드백 (자리 비켜주기)
                const bounding = this.getBoundingClientRect();
                const offset = bounding.y + (bounding.height / 2);
                if (e.clientY - offset > 0) {
                    this.style.borderBottom = "2px solid #2196F3";
                    this.style.borderTop = "";
                } else {
                    this.style.borderTop = "2px solid #2196F3";
                    this.style.borderBottom = "";
                }
            }
        });

        row.addEventListener('dragleave', function() {
            this.style.borderTop = "";
            this.style.borderBottom = "";
        });

        row.addEventListener('drop', function(e) {
            e.preventDefault();
            this.style.borderTop = "";
            this.style.borderBottom = "";
            
            const fromIndex = parseInt(e.dataTransfer.getData("text/plain"));
            const toIndex = index;

            if (fromIndex !== toIndex) {
                onUpdate(fromIndex, toIndex);
            }
        });
    });
}

// [javascript.html] [추가] 순서 저장 버튼 주입 도우미 함수
function injectSortSaveButton(modalId, btnId, onClickCode, tbodyId) {
    // 1. 기존 버튼이 있으면 제거 (위치를 옮기기 위해 아예 삭제 후 다시 생성)
    var existBtn = document.getElementById(btnId);
    if(existBtn) {
        existBtn.remove();
    }

    // 2. 버튼 HTML 생성
    var btnHtml = '<button id="' + btnId + '" class="btn-confirm" ' +
        'onclick="' + onClickCode + '" ' +
        'style="display:none; width:100%; margin: 5px auto 10px auto; background-color:#FF9800; color:white; font-weight:bold; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">' +
        '💾 순서가 변경되었습니다. 저장하려면 클릭하세요!' +
        '</button>';

    // 3. 타겟 위치 찾기 (tbody를 감싸는 table 태그)
    var targetElement = null;
    if (tbodyId) {
        var tbody = document.getElementById(tbodyId);
        if (tbody) {
            targetElement = tbody.closest('table'); // 테이블 요소를 찾습니다.
        }
    }

    // 4. 삽입 (테이블 바로 위에 넣기)
    if(targetElement) {
        targetElement.insertAdjacentHTML('beforebegin', btnHtml);
    } else {
        // 혹시 테이블을 못 찾으면 안전장치로 상단에 표시
        var box = document.querySelector('#' + modalId + ' .editor-modal-box');
        if(box) {
             var title = box.querySelector('h2') || box.querySelector('h3') || box.querySelector('.card-header');
             if(title) title.insertAdjacentHTML('afterend', btnHtml);
             else box.insertAdjacentHTML('afterbegin', btnHtml);
        }
    }
}

// [수정] 토스트 알림창 로직 개선 (중복 방지 & 즉시 갱신)
function showToast(msg) {
    // 1. 기존에 떠 있는 토스트가 있다면 찾습니다.
    var existingToast = document.getElementById("global-toast");

    // 2. 만약 있다면? -> 즉시 삭제(remove)해버립니다. (애니메이션 꼬임 방지)
    if (existingToast) {
        existingToast.remove();
    }

    // 3. 깨끗한 상태에서 새로 만듭니다.
    var toast = document.createElement("div");
    toast.id = "global-toast";
    toast.innerText = msg;
    document.body.appendChild(toast);

    // 4. 약간의 딜레이(10ms) 후 클래스를 붙여 애니메이션 시작
    // (DOM에 붙자마자 클래스를 주면 애니메이션이 안 먹히는 브라우저 특성 고려)
    setTimeout(function() {
        toast.className = "show";
    }, 10);

    // 5. 3초 뒤에 사라지게 설정
    // (전역 변수 불필요, 이 함수 안에서만 도는 타이머 사용)
    setTimeout(function() {
        // 사라지는 애니메이션 (투명도 0)
        if (toast) {
            toast.className = toast.className.replace("show", "");
            
            // 애니메이션(0.3s)이 끝난 후 완전히 삭제
            setTimeout(function() {
                if (toast && toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }
    }, 3000); // 3초 유지
}

// 1. 방학 추가 모달 열기
function openVacationModal() {
    var modal = document.getElementById('vacation-modal');
    if (modal) {
        // 입력창 초기화
        document.getElementById('vac-name').value = '';
        document.getElementById('vac-start').value = '';
        document.getElementById('vac-end').value = '';
        
        // [중요] hidden 클래스를 제거하여 창을 보여줌
        modal.classList.remove('hidden');
    } else {
        alert("오류: 모달창(ID: vacation-modal)을 찾을 수 없습니다.");
    }
}

// 2. 모달 닫기
function closeVacationModal() {
    var modal = document.getElementById('vacation-modal');
    if (modal) modal.classList.add('hidden');
}

// 3. 저장 및 서버 전송
function saveVacation() {
    var name = document.getElementById('vac-name').value;
    var start = document.getElementById('vac-start').value;
    var end = document.getElementById('vac-end').value;

    // 유효성 검사
    if (!name.trim()) { alert("방학 이름을 입력해주세요."); return; }
    if (!start || !end) { alert("시작일과 종료일을 모두 선택해주세요."); return; }
    if (start > end) { alert("종료일이 시작일보다 빠를 수 없습니다."); return; }

    showCustomConfirm(start + " ~ " + end + "\n'" + name + "'을(를) 추가하시겠습니까?", function() {
        closeVacationModal();
        showToast("⏳ 저장 중...");

        // [수정 후] callApi 사용
        callApi('addVacationRange', {
            startDate: start,
            endDate: end,
            vacationName: name
        })
        .then(function(data) {
            // 서버에서 { message: "SUCCESS..." } 형태로 응답이 옴
            var res = data.message; 

            if (res && res.startsWith("SUCCESS")) {
                var count = res.split(':')[1];
                showCustomAlert("✅ " + count + "일 저장 완료!");
                loadMainData(); // 화면 갱신
                
                // 목록 창이 열려있다면 새로고침
                if(!document.getElementById('admin-holiday').classList.contains('hidden')) {
                    renderAdminHolidays();
                }
            } else if (res && res.startsWith("NO_CHANGE")) {
                showCustomAlert("⚠️ 저장된 날짜가 없습니다. (빈 날짜 없음)");
            } else {
                alert(res);
            }
        })
        .catch(function(err) {
            alert("오류 발생: " + err);
        });
    });
}

// 1. 수업일수 계산 및 업데이트 함수
function updateSchoolDaysCount() {
    if (!globalData.dailyData) return;

    // (1) 학년도 확인 (설정값 사용, 없으면 오늘 날짜 기준 추정)
    var schoolYear = globalData.config && globalData.config['학년도'] 
                     ? parseInt(globalData.config['학년도']) 
                     : (new Date().getMonth() >= 2 ? new Date().getFullYear() : new Date().getFullYear() - 1);

    // (2) 계산 기간 설정: 3월 1일 ~ 다음 해 2월 말일
    var startDate = new Date(schoolYear, 2, 1);     // 3월(idx:2) 1일
    var endDate = new Date(schoolYear + 1, 2, 0);   // 3월(idx:2) 0일 = 2월 말일

    var count = 0;

    // (3) 데이터 순회하며 카운트
    globalData.dailyData.forEach(function(row) {
        var dStr = row['날짜']; // 'YYYY-MM-DD' 문자열
        if (!dStr) return;

        // 문자열을 날짜 객체로 변환 (정확한 비교를 위해 split 사용)
        var parts = dStr.split('-');
        var currentDate = new Date(parts[0], parts[1] - 1, parts[2]);

        // 기간 내 날짜인지 확인
        if (currentDate >= startDate && currentDate <= endDate) {
            var holiday = row['휴업일'];
            // ★ 핵심: 휴업일 칸이 비어있으면 수업일로 인정
            if (!holiday || holiday.trim() === "") {
                count++;
            }
        }
    });

    // (4) 화면 표시 업데이트
    var displayEl = document.getElementById('school-days-count');
    if (displayEl) {
        displayEl.innerHTML = "수업일수: <span style='color:#D32F2F; font-size:1.1rem;'>" + count + "</span>일";
    }
}

function openDayDetailModal(dateStr) {
    var source = globalData.dailyData || []; 
    var dayData = source.find(function(d) { return d['날짜'] === dateStr; }) || {};
    
    const title = document.getElementById('detail-title');
    const area = document.getElementById('detail-content-area');
    
    if(!title || !area) return;

    const dayNames = ['일','월','화','수','목','금','토'];
    const dateObj = new Date(dateStr);
    const dayName = dayNames[dateObj.getDay()];
    
    // [복구] 제목: 청록색 세로줄 제거 및 단순 텍스트로 변경
    title.innerText = `${dateStr} (${dayName}) 상세 일정`;
    
    let html = `
        <div class="detail-info-group" style="margin-bottom: 20px; font-size: 1rem;">
            <div class="detail-row"><span class="detail-label" style="font-weight:bold; margin-right:10px; color:#666;">행사명:</span> <b>${dayData['행사'] || '없음'}</b></div>
            <div class="detail-row"><span class="detail-label" style="font-weight:bold; margin-right:10px; color:#666;">비고:</span> ${dayData['비고'] || '-'}</div>
        </div>
        <table class="detail-table">
            <thead>
                <tr>
                    <th style="width:75%;">주요활동</th>
                    <th style="width:25%;">담당자</th>
                </tr>
            </thead>
            <tbody>`;
    
    const acts = (dayData['주요활동'] || '').split('\n');
    const mngs = (dayData['담당자'] || '').split('\n');
    const rowCount = Math.max(acts.length, mngs.length);
    
    for(var i=0; i<rowCount; i++) {
        if(!acts[i] && !mngs[i]) continue;
        html += '<tr>';
        html += '<td class="detail-activity-cell">' + (acts[i] || '') + '</td>';
        html += '<td class="detail-manager-cell">' + (mngs[i] || '') + '</td>';
        html += '</tr>';
    }
    
    if(rowCount === 0 || (rowCount === 1 && !acts[0])) {
        html += `<tr><td colspan="2" style="text-align:center; color:#999; padding:30px;">등록된 상세 일정이 없습니다.</td></tr>`;
    }
    
    html += `</tbody></table>`;
    
    // [복구] 하단 닫기 버튼: 원래의 보라색 버튼 클래스(btn-confirm) 사용 및 스타일 조정
    html += `<div style="text-align:center; margin-top:30px;">
                <button class="btn-confirm" style="padding: 12px 60px; border-radius: 50px; font-size: 1rem;" onclick="closeDayDetailModal()">닫기</button>
             </div>`;

    area.innerHTML = html;
    
    // 기존 닫기 버튼 숨기기 처리
    var oldBtnDiv = document.querySelector('#day-detail-modal-box > div:last-child');
    if(oldBtnDiv && oldBtnDiv.innerHTML.includes('button')) {
        oldBtnDiv.style.display = 'none';
    }

    document.getElementById('day-detail-modal').classList.remove('hidden');
}

function closeDayDetailModal() {
    document.getElementById('day-detail-modal').classList.add('hidden');
}

// 1. 월 변경 함수
function changeMonthlyViewMonth(offset) {
    currentMonthlyViewDate.setMonth(currentMonthlyViewDate.getMonth() + offset);
    refreshMonthlyView();
}

// 2. 이번달로 바로 가기
function goTodayMonthlyView() {
    currentMonthlyViewDate = new Date();
    refreshMonthlyView();
}

// 3. 화면 갱신 함수
function refreshMonthlyView() {
    var year = currentMonthlyViewDate.getFullYear();
    var month = currentMonthlyViewDate.getMonth() + 1;
    
    // 1. 우측 상단 타이틀 업데이트 (ID 확인: monthly-view-title)
    var titleEl = document.getElementById('monthly-view-title');
    if(titleEl) {
        titleEl.innerText = year + '년 ' + String(month).padStart(2, '0') + '월';
    }
    
    // 2. 실제 테이블을 그리는 함수 호출
    renderMonthly(); 
}

/* [javascript.html] 관리자 비밀번호 변경 함수 추가 */
function changeAdminPasswordAction() {
  var newPw = document.getElementById('admin-new-pw').value;
  
  if(!newPw) { 
    showCustomAlert("새로운 비밀번호를 입력해주세요."); 
    return; 
  }
  
  showCustomConfirm("관리자 비밀번호를 변경하시겠습니까?", function() {
    // '관리자비밀번호'는 시트의 설정 키값입니다. (Code.gs updateConfig 사용)
    callApi('updateConfig', {key: '관리자비밀번호', value: newPw})
      .then(function() {
        showToast("비밀번호가 변경되었습니다. ✅");
        document.getElementById('admin-new-pw').value = ''; // 입력창 초기화
        currentAdminPw = newPw; // 현재 로그인된 세션의 비번 정보도 갱신
      })
      .catch(function(err) { 
        showCustomAlert("변경 실패: " + err); 
      });
  });
}

/**
     * [추가] 3월 1일부터 오늘까지의 수업일수 계산 함수
     */
    function renderTodaySchoolDaysCount() {
        if (!globalData.dailyData) return;

        // 1. 기준 날짜 설정 (오늘)
        var today = new Date();
        today.setHours(0,0,0,0); // 시간 초기화

        // 2. 학년도 계산 (1월, 2월인 경우 작년도가 학년도 시작임)
        var currentYear = today.getFullYear();
        var schoolYear = (today.getMonth() < 2) ? currentYear - 1 : currentYear;

        // 3. 계산 범위 설정 (학년도 3월 1일 ~ 오늘)
        var startDate = new Date(schoolYear, 2, 1); // Month는 0부터 시작하므로 2는 3월

        var count = 0;

        // 4. 데이터 순회하며 카운트
        globalData.dailyData.forEach(function(row) {
            var dStr = row['날짜'];
            if (!dStr) return;

            // 문자열 날짜(yyyy-MM-dd)를 Date 객체로 변환
            var parts = dStr.split('-');
            var rDate = new Date(parts[0], parts[1]-1, parts[2]);

            // 범위 체크: 시작일 이상 AND 오늘 이하
            if (rDate >= startDate && rDate <= today) {
                // 휴업일이 비어있어야 수업일
                if (!row['휴업일'] || row['휴업일'].trim() === "") {
                    count++;
                }
            }
        });

        // 5. 화면 표시
        var badge = document.getElementById('current-school-days-badge');
        if (badge) {
            badge.innerText = "오늘까지 수업일수: " + count + "일";
        }
    }

function renderWeeklyPlan() {
    var container = document.getElementById('weekly-slider');
    if (!container) return;
    
    container.innerHTML = ""; // 초기화

    // [레이아웃] 5일 고정 (CSS Grid 사용)
    container.style.display = "grid";
    container.style.gridTemplateColumns = "repeat(5, 1fr)"; // 가로 5등분
    container.style.gap = "12px"; // 박스 사이 간격

    // 기준일(월요일)부터 5일(금요일)까지만 반복
    for (var i = 0; i < 5; i++) {
        var loopDate = new Date(currentWeeklyStartDate);
        loopDate.setDate(currentWeeklyStartDate.getDate() + i);

        var ymd = getYmdString(loopDate); // yyyy-mm-dd 형식
        
        // 데이터 찾기
        var rowData = null;
        if (globalData.dailyData) {
            rowData = globalData.dailyData.find(function(r) { return r['날짜'] === ymd; });
        }

        // 내용 표시 HTML 생성
        var displayHtml = "";
        if (rowData) {
            // 1. 휴업일
            if(rowData['휴업일'] && rowData['휴업일'].trim() !== "") {
                 displayHtml += `<div class="day-holiday-label">🏖️ ${rowData['휴업일']}</div>`;
            }
            // 2. 행사
            if(rowData['행사'] && rowData['행사'].trim() !== "") {
                 displayHtml += `<div class="day-event">🔹 ${rowData['행사']}</div>`;
            }
            // 3. 주요활동
            if(rowData['주요활동'] && rowData['주요활동'].trim() !== "") {
                 displayHtml += `<div class="day-activity">${rowData['주요활동']}</div>`;
            }
        }
        
        var yoil = ['일','월','화','수','목','금','토'][loopDate.getDay()];
        var dateLabel = (loopDate.getMonth() + 1) + "." + loopDate.getDate();

        // 오늘 날짜 확인
        var isToday = (globalData.todayStr === ymd);
        
        // 기본 클래스 (호버 효과 포함)
        var cardClass = "day-card";
        if (isToday) cardClass += " today";

        // [★수정] 오늘 날짜일 경우: 빨간 테두리 + 아이보리 배경 강제 적용
        var todayStyle = "";
        var todayBadgeColor = "#7C3AED"; // 기본 보라색

        if (isToday) {
            // 빨간색 테두리(#FF5252)와 아이보리색 배경(#FFFBE6)
            todayStyle = "border: 2px solid #FF5252 !important; background-color: #FFFBE6 !important;";
            todayBadgeColor = "#FF5252"; // 뱃지도 빨간색으로 맞춤
        }

        // 휴업일 날짜 텍스트 빨간색 처리
        var isHolidayDate = (rowData && rowData['휴업일'] && rowData['휴업일'] !== "");
        var dateClass = isHolidayDate ? "day-date holiday-text" : "day-date";
        
        // '오늘' 뱃지
        var activeBadge = isToday ? `<span style='font-size:0.7rem; color:white; background:${todayBadgeColor}; padding:1px 4px; border-radius:4px; margin-left:4px;'>오늘</span>` : "";

        // HTML 생성
        var html = `
            <div class="${cardClass}" onclick="openDayDetailModal('${ymd}')" 
                 style="min-height:130px; ${todayStyle}">
                <span class="${dateClass}">
                    ${dateLabel}(${yoil}) ${activeBadge}
                </span>
                <div class="day-content">
                    ${displayHtml}
                </div>
            </div>
        `;
        container.insertAdjacentHTML('beforeend', html);
    }
}

// [보조] 주간 이동 버튼용 함수 (index.html의 버튼에서 호출)
function moveWeek(direction) {
    // direction이 5 또는 -5 (또는 7)
    // 다음주/이전주 월요일로 이동
    var daysToAdd = (direction > 0) ? 7 : -7; 
    currentWeeklyStartDate.setDate(currentWeeklyStartDate.getDate() + daysToAdd);
    renderWeeklyPlan();
}

/**
 * [UI] 데이터 로딩 중에 보여줄 스켈레톤(뼈대) UI 생성
 * - 월중행사, 보결, 게시판 등 주요 영역에 가짜 회색 박스를 그립니다.
 */
function showSkeletonUI() {
    // 1. 월중행사 테이블 스켈레톤
    var monthlyBody = document.querySelector('#monthly-table tbody');
    if (monthlyBody) {
        var html = '';
        // 5줄 정도 가짜 데이터를 만듭니다.
        for (var i = 0; i < 5; i++) {
            html += `
                <tr>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text short"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text short"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                    <td class="skeleton-cell">
                        <div class="skeleton-box skeleton-text long"></div>
                        <div class="skeleton-box skeleton-text" style="width:60%"></div>
                    </td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text short"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                </tr>
            `;
        }
        monthlyBody.innerHTML = html;
    }

    // 2. 보결 현황 테이블 스켈레톤
    var subBody = document.querySelector('#substitute-table tbody');
    if (subBody) {
        var html = '';
        for (var i = 0; i < 3; i++) {
            html += `
                <tr>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text short"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text short"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                    <td class="skeleton-cell"><div class="skeleton-box skeleton-text"></div></td>
                </tr>
            `;
        }
        subBody.innerHTML = html;
    }
}

/**
 * [자동 갱신] 1분마다 서버에 변경사항이 있는지 물어봅니다.
 */
function startAutoRefreshLoop() {
    setInterval(function() {
        // 1. 안전장치: 모달(입력창)이 열려있으면 절대 새로고침 금지! (입력 데이터 보호)
        var openModals = document.querySelectorAll('.modal:not(.hidden)'); // hidden 클래스가 없는 모달 찾기
        // 모달 구현 방식에 따라 클래스명 확인 필요 (보통 style.display != 'none' 체크)
        var isModalOpen = false;

        // 모달 오버레이가 활성화되어 있는지 체크 (선생님 코드 기준)
        var overlay = document.getElementById('modal-overlay');
        if (overlay && !overlay.classList.contains('hidden')) {
            isModalOpen = true;
        }

        if (isModalOpen) {
            console.log("입력 중이라 자동 갱신 건너뜀");
            return;
        }

        // 2. 서버에 시간 확인 요청
        callApi('checkLastUpdate')
            .then(function(serverTime) {
                // 둘 다 숫자로 바꿔서 비교 (안전장치)
                if (Number(serverTime) > Number(lastClientUpdateTime) && lastClientUpdateTime !== "0") {
                    console.log("♻️ 새 데이터 감지! (" + lastClientUpdateTime + " -> " + serverTime + ")");
                    showToast("데이터가 갱신되어 새로고침합니다.");
                    
                    // 데이터 갱신 요청 (이 함수도 내부적으로 callApi를 쓰도록 수정되었어야 함)
                    loadAllData('DAILY'); 
                } else {
                    // (디버깅용) 갱신 안 함 로그
                    console.log("통과: 서버(" + serverTime + ") vs 내꺼(" + lastClientUpdateTime + ")");
                }
            })
            .catch(function(err) {
                console.error("자동 갱신 체크 실패:", err);
            });

    }, 60000); // 60000ms = 1분마다 실행
}

// [보조 함수] 압축 해제 (pako 라이브러리 사용)
// javascript.html 맨 아래에 넣어주세요.
function unzipData(base64Data) {
    try {
        var strData = atob(base64Data);
        var charData = strData.split('').map(function(x){return x.charCodeAt(0);});
        var binData = new Uint8Array(charData);
        var data = pako.inflate(binData);
        var str = String.fromCharCode.apply(null, new Uint16Array(data));
        return decodeURIComponent(escape(str));
    } catch (e) {
        console.error("압축 해제 실패:", e);
        return "{}";
    }
}

/**
 * [필수 추가] 서버의 loadAllData 함수를 호출하는 연결 다리
 * 이 함수가 없으면 "loadAllData is not defined" 에러가 뜹니다.
 */
function loadAllData(type) {
    if (!type) type = 'ALL'; // 타입이 없으면 전체 로딩
    
    console.log("🚀 데이터 로딩 요청 시작(자동갱신): " + type);
    
    callApi('loadAllData', { forceRefreshType: type }) // 파라미터 이름 주의!
            .then(onDataLoaded) // 성공 시 onDataLoaded 함수 실행
            .catch(function(err) { // 실패 시 에러 처리
                console.error("데이터 로딩 실패: " + err);
                showToast("데이터를 불러오지 못했습니다.");
            });
}

/**
 * [UI 기능] 비밀번호 입력창에서 엔터(Enter)키 누르면 로그인 실행
 */
document.addEventListener("DOMContentLoaded", function() {
    
    // 아까 찾으신 비밀번호 입력칸 ID ('input-pw')
    var pwInput = document.getElementById('input-pw'); 

    if (pwInput) {
        pwInput.addEventListener("keyup", function(event) {
            // 엔터키(Enter)가 눌렸는지 확인
            if (event.key === "Enter") {
                event.preventDefault(); // 엔터 키의 기본 동작 막기
                
                // ★ 방금 찾으신 로그인 실행 함수!
                confirmModal(); 
            }
        });
    }
});