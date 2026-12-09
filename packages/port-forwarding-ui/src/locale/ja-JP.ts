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
  'port-forwarding-ui': {
    menu: {
      title: 'ポートフォワーディング',
    },
    list: {
      empty: 'ポートフォワーディングルールがありません。「+」をクリックして作成してください。',
      newLocal: 'ローカルフォワーディング',
      newRemote: 'リモートフォワーディング',
      newDynamic: 'ダイナミックフォワーディング',
    },
    editor: {
      title: 'ポートフォワーディング',
      typeLocal: 'ローカル',
      typeRemote: 'リモート',
      typeDynamic: 'ダイナミック',
      label: 'ラベル',
      localPort: 'ローカルポート',
      remotePort: 'リモートポート',
      bindAddress: 'バインドアドレス',
      bindAddressRemoteTip: 'すべてのインターフェース（0.0.0.0）にバインドして外部アクセスを許可するには、リモートサーバーの sshd_config で GatewayPorts を yes または clientspecified に設定してください。',
      intermediateHost: '中継ホスト',
      remoteHost: 'リモートホスト',
      destinationAddress: '宛先アドレス',
      destinationPort: '宛先ポート',
      addHost: 'ホストを選択',
      removeHost: 'ホストを削除',
    },
    diagram: {
      localMachine: 'ローカル',
      intermediateHost: '中継ホスト',
      remoteHost: 'リモート',
      target: 'ターゲット',
    },
    status: {
      idle: '待機中',
      starting: '起動中',
      authenticating: '認証中',
      active: '稼働中',
      failed: '失敗',
      stopping: '停止中',
      closed: '終了',
      connections: '{0} 接続',
    },
    action: {
      start: '開始',
      stop: '停止',
      restart: '再起動',
      edit: '編集',
      delete: '削除',
      save: '保存',
      cancel: 'キャンセル',
      create: '作成',
    },
    auth: {
      connectionFailed: '接続に失敗しました。このダイアログを閉じてからやり直してください。',
      hostKey: {
        unknownTitle: '不明なホスト鍵',
        unknownSubtitle: 'このサーバーの真正性は確認されていません。信頼する前にフィンガープリントを確認してください。',
        changedTitle: 'ホスト鍵が変更されました',
        changedSubtitle: 'セキュリティ上の問題が検出されました。サーバーが再インストールされたか、接続が傍受されている可能性があります。',
        algorithm: 'アルゴリズム',
        fingerprint: 'フィンガープリント',
        previousFingerprint: '以前のフィンガープリント',
        addAndContinue: '追加して続行',
        replace: '置換して続行',
        acceptOnce: '今回のみ許可',
        reject: 'キャンセル',
      },
      keyboardInteractive: {
        title: '認証が必要です',
        submit: '送信',
        cancel: 'キャンセル',
      },
      changePassword: {
        title: 'パスワードの変更が必要です',
        placeholder: '新しいパスワード',
      },
    },
    confirm: {
      delete: {
        title: '転送ルールを削除',
        description: 'この操作は元に戻せません。',
      },
    },
  },
};

export default locale;
