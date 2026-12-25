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
      snippets: '程式碼片段',
    },
    explorer: {
      newSnippet: '新增片段',
      newPackage: '新增分組',
      search: '搜尋...',
      empty: '尚無程式碼片段',
      runInTerminal: '在目前終端機執行',
      runOnTargetHosts: '在目標主機上執行',
      noActiveTerminal: '沒有可執行的使用中終端機',
    },
    editor: {
      createTitle: '新增程式碼片段',
      editTitle: '編輯程式碼片段',
      label: '名稱',
      labelPlaceholder: '片段名稱',
      description: '描述',
      descriptionPlaceholder: '選填描述',
      package: '分組',
      noPackage: '未分組',
      script: '腳本',
      scriptPlaceholder: '# 在此輸入指令',
      targets: '執行目標',
      addTargets: '新增目標',
      run: '執行',
      paste: '貼上',
      cancel: '取消',
      save: '儲存',
      create: '建立',
      searchHost: '搜尋主機...',
      noHosts: '沒有可用主機',
    },
    contextMenu: {
      run: '執行',
      paste: '貼上',
      edit: '編輯',
      duplicate: '複製',
      moveToPackage: '移至分組',
      delete: '刪除',
      deletePackage: '刪除分組',
      rename: '重新命名',
    },
    confirm: {
      deletePackageDesc: '確定刪除分組「{0}」嗎？該分組中的所有程式碼片段也將一併刪除。',
      delete: '刪除',
    },
  },
};

export default locale;
