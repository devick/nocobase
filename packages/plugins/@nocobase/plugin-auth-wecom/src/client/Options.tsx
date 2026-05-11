/**
 * WecomOptions — 企业微信认证器管理配置表单
 *
 * 在 NocoBase 后台 "认证管理" 中配置企微参数：
 * - 企业ID (corpid)
 * - 应用ID (agentid)
 * - 应用Secret
 * - 自动注册开关
 * - 自动同步开关
 * - 回调配置
 * - 字段映射
 */

import React from 'react';
import { SchemaComponent } from '@nocobase/client';
import { useAuthTranslation } from './locale';

export const WecomOptions = () => {
  const { t } = useAuthTranslation();

  return (
    <SchemaComponent
      scope={{ t }}
      schema={{
        type: 'object',
        properties: {
          // ===== 公开配置（前后端可见） =====
          public: {
            type: 'object',
            'x-decorator': 'FormItem',
            properties: {
              corpid: {
                type: 'string',
                title: '{{t("Corp ID")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Input',
                'x-component-props': {
                  placeholder: 'ww1234567890abcdef',
                },
                description: '{{t("Enterprise ID from WeCom admin console")}}',
              },
              agentid: {
                type: 'string',
                title: '{{t("Agent ID")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Input',
                'x-component-props': {
                  placeholder: '1000002',
                },
                description: '{{t("Application Agent ID from WeCom admin console")}}',
              },
              allowSignUp: {
                type: 'boolean',
                title: '{{t("Allow sign up automatically")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Checkbox',
                description: '{{t("Automatically create NocoBase user when WeCom user signs in for the first time")}}',
                default: true,
              },
              autoSync: {
                type: 'boolean',
                title: '{{t("Enable auto sync")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Checkbox',
                description: '{{t("Periodically sync WeCom contacts to NocoBase")}}',
                default: false,
              },
              syncInterval: {
                type: 'number',
                title: '{{t("Sync interval (seconds)")}}',
                'x-decorator': 'FormItem',
                'x-component': 'InputNumber',
                'x-component-props': {
                  min: 300,
                  max: 86400,
                },
                'x-visible': '{{$values.autoSync}}',
                default: 3600,
                description: '{{t("Minimum 300s, recommended 3600s (1 hour)")}}',
              },
            },
          },
          // ===== 敏感配置（仅后端可见） =====
          secret: {
            type: 'string',
            title: '{{t("Secret")}}',
            'x-decorator': 'FormItem',
            'x-component': 'Password',
            description: '{{t("Application Secret from WeCom admin console. Keep it safe!")}}',
          },
          // ===== 回调配置 =====
          callback: {
            type: 'object',
            title: '{{t("Callback Configuration")}}',
            'x-decorator': 'FormItem',
            properties: {
              token: {
                type: 'string',
                title: '{{t("Callback Token")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Input',
                description: '{{t("Used for WeCom callback signature verification")}}',
              },
              encodingAesKey: {
                type: 'string',
                title: '{{t("EncodingAESKey")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Input',
                'x-component-props': {
                  maxLength: 43,
                },
                description: '{{t("43-character Base64 key for callback message encryption")}}',
              },
            },
          },
          // ===== 字段映射 =====
          fieldMapping: {
            type: 'object',
            title: '{{t("Field Mapping")}}',
            'x-decorator': 'FormItem',
            description: '{{t("Map WeCom user fields to NocoBase user fields")}}',
            properties: {
              nickname: {
                type: 'string',
                title: '{{t("Nickname")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Select',
                enum: [
                  { label: 'name', value: 'name' },
                  { label: 'userid', value: 'userid' },
                  { label: 'alias', value: 'alias' },
                ],
                default: 'name',
              },
              phone: {
                type: 'string',
                title: '{{t("Phone")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Select',
                enum: [
                  { label: 'mobile', value: 'mobile' },
                ],
                default: 'mobile',
              },
              email: {
                type: 'string',
                title: '{{t("Email")}}',
                'x-decorator': 'FormItem',
                'x-component': 'Select',
                enum: [
                  { label: 'email', value: 'email' },
                  { label: 'biz_mail', value: 'biz_mail' },
                ],
                default: 'email',
              },
            },
          },
        },
      }}
    />
  );
};
