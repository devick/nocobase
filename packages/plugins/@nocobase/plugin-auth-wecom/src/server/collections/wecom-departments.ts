/**
 * wecom_departments — 企微部门缓存表
 *
 * 缓存企业微信部门数据，并记录与 NocoBase 角色/部门的映射关系。
 */

export default {
  name: 'wecom_departments',
  title: '{{t("WeCom Departments")}}',
  fields: [
    {
      type: 'bigInt',
      name: 'id',
      primaryKey: true,
      autoIncrement: true,
    },
    {
      type: 'integer',
      name: 'wecom_dept_id',
      title: '{{t("WeCom Department ID")}}',
      unique: true,
      index: true,
    },
    {
      type: 'string',
      name: 'name',
      title: '{{t("Department Name")}}',
    },
    {
      type: 'integer',
      name: 'parentid',
      title: '{{t("Parent Department ID")}}',
      index: true,
    },
    {
      type: 'bigInt',
      name: 'noco_role_id',
      title: '{{t("Mapped NocoBase Role ID")}}',
    },
    {
      type: 'json',
      name: 'raw_data',
      title: '{{t("Raw Data")}}',
      defaultValue: {},
    },
  ],
};
