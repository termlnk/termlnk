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

const locale = {
  'snippet-ui': {
    menu: {
      snippets: '스니펫',
    },
    explorer: {
      newSnippet: '새 스니펫',
      newPackage: '새 패키지',
      search: '검색...',
      empty: '스니펫이 없습니다',
      runInTerminal: '현재 터미널에서 실행',
      runOnTargetHosts: '대상 호스트에서 실행',
      noActiveTerminal: '실행할 수 있는 활성 터미널이 없습니다',
    },
    editor: {
      createTitle: '새 스니펫',
      editTitle: '스니펫 편집',
      label: '이름',
      labelPlaceholder: '스니펫 이름',
      description: '설명',
      descriptionPlaceholder: '선택적 설명',
      package: '패키지',
      noPackage: '패키지 없음',
      script: '스크립트',
      scriptPlaceholder: '# 명령어를 입력하세요',
      targets: '실행 대상',
      addTargets: '대상 추가',
      run: '실행',
      paste: '붙여넣기',
      cancel: '취소',
      save: '저장',
      create: '생성',
      searchHost: '호스트 검색...',
      noHosts: '사용 가능한 호스트가 없습니다',
    },
    contextMenu: {
      run: '실행',
      paste: '붙여넣기',
      edit: '편집',
      duplicate: '복제',
      moveToPackage: '패키지로 이동',
      delete: '삭제',
      deletePackage: '패키지 삭제',
      rename: '이름 변경',
    },
    confirm: {
      deletePackageDesc: '패키지 "{0}"을(를) 삭제하시겠습니까? 이 패키지의 모든 스니펫도 함께 삭제됩니다.',
      delete: '삭제',
    },
  },
};

export default locale;
