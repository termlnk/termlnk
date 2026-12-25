/**
 * Copyright 2026-present Termlnk
 *
 * Licensed under the PolyForm Noncommercial License 1.0.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://polyformproject.org/licenses/noncommercial/1.0.0
 *
 * Use of this software for any commercial purpose is prohibited.
 * The software is provided "AS IS", WITHOUT WARRANTY OR CONDITION OF ANY KIND,
 * either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import type enUS from './en-US';

const locale: typeof enUS = {
  'sftp-ui': {
    menu: { sftp: 'SFTP' },
    header: {
      'toggle-enter': 'SFTP 브라우저 열기',
      'toggle-exit': 'SFTP 브라우저 닫기',
    },
    connection: {
      title: 'SFTP 연결',
      status: { connecting: '연결 중...', authenticating: '인증 중...', opening: 'SFTP 열는 중...', ready: '연결됨', error: '연결 실패' },
      action: { close: '닫기', retry: '재시도', continue: '계속' },
      password: { title: '비밀번호 필요', placeholder: '비밀번호 입력', retryPlaceholder: '비밀번호를 입력하고 다시 시도' },
    },
    browser: { local: '로컬', remote: '원격', empty: '빈 디렉토리', loading: '로딩 중...', items: '{0}개 항목', selected: '{0}개 선택됨', showHidden: '숨김 파일 표시', hideHidden: '숨김 파일 숨기기', goUp: '상위 폴더로', dropDownload: '놓으면 {0}(으)로 다운로드', dropUpload: '놓으면 {0}(으)로 업로드' },
    file: { name: '이름', size: '크기', modified: '수정 날짜', permissions: '권한' },
    action: { download: '다운로드', downloadToBrowser: '브라우저로 다운로드', upload: '업로드', rename: '이름 변경', delete: '삭제', newFolder: '새 폴더', permissions: '권한', refresh: '새로고침', uploadFromBrowser: '브라우저에서 업로드', cancel: '취소', create: '만들기', apply: '적용' },
    transfer: { title: '전송', clearCompleted: '완료된 전송 지우기', active: '{0}개 진행 중', cancelled: '취소됨' },
    dialog: {
      delete: {
        fileTitle: '파일 삭제',
        folderTitle: '폴더 삭제',
        fileMessage: '"{0}"을(를) 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.',
        folderMessage: '"{0}" 및 그 안의 모든 항목을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.',
      },
      rename: { title: '이름 변경', label: '새 이름' },
      newFolder: { title: '새 폴더', placeholder: '폴더 이름' },
      permissions: { title: '권한', owner: '소유자', group: '그룹', others: '기타', read: '읽기', write: '쓰기', execute: '실행', octal: '8진수' },
    },
    page: { selectHost: '호스트 선택', selectHostHint: '호스트를 선택하여 파일을 탐색하세요', noHosts: '사용 가능한 호스트가 없습니다', disconnect: '연결 끊기' },
  },
};

export default locale;
