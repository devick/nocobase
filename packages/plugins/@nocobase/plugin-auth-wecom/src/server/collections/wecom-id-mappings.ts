/**
 * wecom_id_mappings — 企微ID ↔ NocoBase用户映射表
 *
 * 存储企业微信 userid 与 NocoBase 用户之间的映射关系，
 * 同时通过 usersAuthenticators 中间表的 uuid 字段进行认证关联。
 */

export default {
  name: 'wecom_id_mappings',
  title: '{{t("WeCom ID Mappings")}}',
  fields: [
    {
      type: 'bigInt',
      name: 'id',
      primaryKey: true,
      autoIncrement: true,
    },
    {
      type: 'string',
      name: 'wecom_userid',
      title: '{{t("WeCom User ID")}}',
      unique: true,
      index: true,
    },
    {
      type: 'bigInt',
      name: 'noco_user_id',
      title: '{{t("NocoBase User ID")}}',
      index: true,
    },
    {
      type: 'date',
      name: 'last_synced_at',
      title: '{{t("Last Synced At")}}',
    },
    {
      type: 'json',
      name: 'raw_data',
      title: '{{t("Raw Data")}}',
      defaultValue: {},
    },
  ],
};
