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
  'acp-ui': {
    'new-session': {
      'local-terminal': '로컬 터미널 새로 만들기',
      agents: 'AI Agent',
      'manage-agents': 'Agent 관리…',
    },
    session: {
      stop: '중지',
      connecting: '연결 중…',
      'message-placeholder': 'Agent에게 메시지 보내기…',
    },
    launch: {
      'failed-title': '{0}을(를) 시작할 수 없습니다',
      'failed-body-title': 'Agent 시작에 실패했습니다',
      retry: '다시 시도',
      'sign-in': '로그인',
      installing: '에이전트 설치 중…',
      'installing-hint': '처음 한 번만 다운로드합니다. 완료되면 세션이 시작됩니다.',
    },
    settings: {
      tab: 'Agent',
      'tab-description': 'Termlnk에서 실행할 수 있는 코딩 Agent: Claude Code, Codex 및 Agent Client Protocol을 지원하는 Agent.',
      providers: 'Providers',
      'no-providers': '구성된 Provider가 없습니다.',
      'add-provider': 'Provider 추가',
      'search-providers': 'providers 검색',
      'no-matches': '일치하는 결과가 없습니다.',
      'install-guide': '설치 안내',
      add: '추가',
      remove: '제거',
      install: '설치',
      update: '업데이트',
      'install-over-path': 'Termlnk용으로 {0}을(를) 설치합니다. PATH의 버전보다 우선합니다',
      'foreign-on-path': 'PATH의 {0}은(는) {1}에서 제공되며 이 에이전트가 사용하는 패키지와 달라 무시됩니다',
      'outdated-on-path': 'PATH의 {0} 버전은 {1}(으)로 이 에이전트에 필요한 {2}보다 낮아 무시됩니다',
      'model-count': 'Model {0}개',
      status: {
        installed: '설치됨',
        'from-path': 'PATH',
        'update-available': '{0}(으)로 업데이트 가능',
        installing: '설치 중…',
        'install-failed': '설치 실패',
        'not-found': 'PATH에서 찾을 수 없음',
        requires: '{0} 필요',
        'not-installed': '설치되지 않음',
        disabled: '비활성화',
      },
      'search-models': 'Models 검색',
      discovered: '발견됨',
      'no-models': '이 Agent는 Model을 알리지 않습니다.',
      'not-probed': '새로고침하여 이 Agent가 지원하는 기능을 확인하세요.',
      'add-model': 'Model 추가',
      'model-id-placeholder': '예: anthropic/claude-opus-5',
      diagnose: '진단',
      refresh: '새로고침',
      'updated-at': '{0} 업데이트',
      'just-now': '방금',
      'minutes-ago': '{0}분 전',
      'hours-ago': '{0}시간 전',
      'days-ago': '{0}일 전',
    },
  },
};

export default locale;
