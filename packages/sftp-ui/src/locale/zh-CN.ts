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
    menu: {
      sftp: 'SFTP',
    },
    header: {
      'toggle-enter': '打开 SFTP 浏览器',
      'toggle-exit': '关闭 SFTP 浏览器',
    },
    connection: {
      title: 'SFTP 连接',
      status: {
        connecting: '正在连接...',
        authenticating: '正在认证...',
        opening: '正在打开 SFTP...',
        ready: '已连接',
        error: '连接失败',
      },
      action: {
        close: '关闭',
        retry: '重试',
        continue: '继续',
      },
      password: {
        title: '需要密码',
        placeholder: '请输入密码',
        retryPlaceholder: '输入密码后重试',
      },
    },
    browser: {
      local: '本地',
      remote: '远程',
      empty: '空目录',
      loading: '加载中...',
      items: '{0} 个项目',
      selected: '已选择 {0} 项',
      showHidden: '显示隐藏文件',
      hideHidden: '不显示隐藏文件',
      goUp: '上一级',
      dropDownload: '松开以下载到 {0}',
      dropUpload: '松开以上传到 {0}',
    },
    file: {
      name: '名称',
      size: '大小',
      modified: '修改时间',
      permissions: '权限',
    },
    action: {
      download: '下载',
      downloadToBrowser: '下载到浏览器',
      upload: '上传',
      rename: '重命名',
      delete: '删除',
      newFolder: '新建文件夹',
      permissions: '权限',
      refresh: '刷新',
      uploadFromBrowser: '从浏览器上传',
      cancel: '取消',
      create: '创建',
      apply: '应用',
    },
    transfer: {
      title: '传输',
      clearCompleted: '清除已完成',
      active: '{0} 个进行中',
      cancelled: '已取消',
    },
    dialog: {
      delete: {
        fileTitle: '删除文件',
        folderTitle: '删除文件夹',
        fileMessage: '确定要删除“{0}”吗？此操作无法撤销。',
        folderMessage: '确定要删除“{0}”及其中的所有内容吗？此操作无法撤销。',
      },
      rename: {
        title: '重命名',
        label: '新名称',
      },
      newFolder: {
        title: '新建文件夹',
        placeholder: '文件夹名称',
      },
      permissions: {
        title: '权限',
        owner: '所有者',
        group: '用户组',
        others: '其他',
        read: '读取',
        write: '写入',
        execute: '执行',
        octal: '八进制',
      },
    },
    page: { selectHost: '选择主机', selectHostHint: '选择主机以浏览文件', noHosts: '没有可用的主机', disconnect: '断开连接' },
  },
};

export default locale;
