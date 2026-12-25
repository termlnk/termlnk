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
  'rpc-server': {
    'ssh-marker': {
      'lost-network': '연결 끊김: 네트워크 중단',
      'lost-server': '연결 끊김: 서버가 연결을 닫음',
      'lost-manual': '연결을 끊고 다시 연결하는 중',
      reconnected: '다시 연결됨. 새 셸입니다',
    },
  },
};

export default locale;
