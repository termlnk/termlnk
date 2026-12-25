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
  'sftp-ui': {
    menu: {
      sftp: 'SFTP',
    },
    header: {
      'toggle-enter': 'Open SFTP browser',
      'toggle-exit': 'Close SFTP browser',
    },
    connection: {
      title: 'SFTP Connection',
      status: {
        connecting: 'Connecting...',
        authenticating: 'Authenticating...',
        opening: 'Opening SFTP...',
        ready: 'Connected',
        error: 'Connection failed',
      },
      action: {
        close: 'Close',
        retry: 'Retry',
        continue: 'Continue',
      },
      password: {
        title: 'Password Required',
        placeholder: 'Enter password',
        retryPlaceholder: 'Enter password to retry',
      },
    },
    browser: {
      local: 'Local',
      remote: 'Remote',
      empty: 'Empty directory',
      loading: 'Loading...',
      items: '{0} items',
      selected: '{0} selected',
      showHidden: 'Show hidden files',
      hideHidden: 'Hide hidden files',
      goUp: 'Go up',
      dropDownload: 'Drop to download to {0}',
      dropUpload: 'Drop to upload to {0}',
    },
    file: {
      name: 'Name',
      size: 'Size',
      modified: 'Modified',
      permissions: 'Permissions',
    },
    action: {
      download: 'Download',
      downloadToBrowser: 'Download to browser',
      upload: 'Upload',
      rename: 'Rename',
      delete: 'Delete',
      newFolder: 'New Folder',
      permissions: 'Permissions',
      refresh: 'Refresh',
      uploadFromBrowser: 'Upload from your browser',
      cancel: 'Cancel',
      create: 'Create',
      apply: 'Apply',
    },
    transfer: {
      title: 'Transfers',
      clearCompleted: 'Clear completed',
      active: '{0} active',
      cancelled: 'Cancelled',
    },
    dialog: {
      delete: {
        fileTitle: 'Delete File',
        folderTitle: 'Delete Folder',
        fileMessage: 'Delete "{0}"? This cannot be undone.',
        folderMessage: 'Delete "{0}" and everything in it? This cannot be undone.',
      },
      rename: {
        title: 'Rename',
        label: 'New name',
      },
      newFolder: {
        title: 'New Folder',
        placeholder: 'Folder name',
      },
      permissions: {
        title: 'Permissions',
        owner: 'Owner',
        group: 'Group',
        others: 'Others',
        read: 'Read',
        write: 'Write',
        execute: 'Execute',
        octal: 'Octal',
      },
    },
    page: { selectHost: 'Select Host', selectHostHint: 'Select a host to browse its files', noHosts: 'No hosts available', disconnect: 'Disconnect' },
  },
};

export default locale;
