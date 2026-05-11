/**
 * wecom_sync_logs — 同步日志表
 *
 * 记录每次同步操作的详细日志，包括拉取同步和回调同步。
 */

export default {
  name: 'wecom_sync_logs',
  title: '{{t("WeCom Sync Logs")}}',
  fields: [
    {
      type: 'bigInt',
      name: 'id',
      primaryKey: true,
      autoIncrement: true,
    },
    {
      type: 'string',
      name: 'sync_type',
      title: '{{t("Sync Type")}}',
      // pull | callback
    },
    {
      type: 'string',
      name: 'scope',
      title: '{{t("Scope")}}',
      // user | department
    },
    {
      type: 'string',
      name: 'status',
      title: '{{t("Status")}}',
      // success | failed | partial
    },
    {
      type: 'integer',
      name: 'total_count',
      title: '{{t("Total Count")}}',
      defaultValue: 0,
    },
    {
      type: 'integer',
      name: 'success_count',
      title: '{{t("Success Count")}}',
      defaultValue: 0,
    },
    {
      type: 'text',
      name: 'error_detail',
      title: '{{t("Error Detail")}}',
    },
    {
      type: 'date',
      name: 'started_at',
      title: '{{t("Started At")}}',
    },
    {
      type: 'date',
      name: 'finished_at',
      title: '{{t("Finished At")}}',
    },
  ],
};
