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
      'lost-network': '連線已中斷：網路中斷',
      'lost-server': '連線已中斷：伺服器關閉了連線',
      'lost-manual': '已中斷，正在重新連線',
      reconnected: '已重新連線，這是新的 shell',
    },
  },
};

export default locale;
