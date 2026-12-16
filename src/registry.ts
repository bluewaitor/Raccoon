import { lazy, type LazyExoticComponent, type ComponentType } from 'react';
import type { TranslationKey } from './i18n/types';

export interface ToolRegistration {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  icon: string;
  component: LazyExoticComponent<ComponentType>;
}

const toolDefs: {
  id: string;
  nameKey: TranslationKey;
  descKey: TranslationKey;
  keywords: string[];
  icon: string;
  component: LazyExoticComponent<ComponentType>;
}[] = [
  {
    id: 'timestamp',
    nameKey: 'timestamp.name',
    descKey: 'timestamp.description',
    keywords: ['timestamp', 'time', 'date', 'epoch', 'unix', 'iso'],
    icon: 'TS',
    component: lazy(() => import('./tools/timestamp/Tool')),
  },
  {
    id: 'batch-timestamp',
    nameKey: 'batchTime.name',
    descKey: 'batchTime.description',
    keywords: ['timestamp', 'batch', 'epoch', '批量', '时间戳', '日志'],
    icon: 'TS+',
    component: lazy(() => import('./tools/batch-timestamp/Tool')),
  },
  {
    id: 'json',
    nameKey: 'json.name',
    descKey: 'json.description',
    keywords: ['json', 'format', 'minify', 'validate', 'pretty'],
    icon: '{ }',
    component: lazy(() => import('./tools/json/Tool')),
  },
  {
    id: 'json-diff',
    nameKey: 'jsonDiff.name',
    descKey: 'jsonDiff.description',
    keywords: ['json', 'diff', 'compare', '对比', '差异', '接口'],
    icon: '+/−',
    component: lazy(() => import('./tools/json-diff/Tool')),
  },
  {
    id: 'json-time',
    nameKey: 'jsonTime.name',
    descKey: 'jsonTime.description',
    keywords: ['json', 'time', 'timestamp', 'date', 'utc', '时间戳', '日期', '时间字段'],
    icon: 'J·T',
    component: lazy(() => import('./tools/json-time/Tool')),
  },
  {
    id: 'json-extract',
    nameKey: 'jsonExtract.name',
    descKey: 'jsonExtract.description',
    keywords: ['json', 'extract', 'fields', 'table', '字段', '提取', '表格'],
    icon: '{→}',
    component: lazy(() => import('./tools/json-extract/Tool')),
  },
  {
    id: 'base64',
    nameKey: 'base64.name',
    descKey: 'base64.description',
    keywords: ['base64', 'b64', 'encode', 'decode'],
    icon: 'B64',
    component: lazy(() => import('./tools/base64/Tool')),
  },
  {
    id: 'url',
    nameKey: 'url.name',
    descKey: 'url.description',
    keywords: ['url', 'uri', 'encode', 'decode', 'percent'],
    icon: 'URL',
    component: lazy(() => import('./tools/url/Tool')),
  },
  {
    id: 'url-query',
    nameKey: 'urlQuery.name',
    descKey: 'urlQuery.description',
    keywords: ['url', 'query', 'params', 'searchparams', '参数', '查询参数'],
    icon: '?=',
    component: lazy(() => import('./tools/url-query/Tool')),
  },
  {
    id: 'text-lines',
    nameKey: 'textLines.name',
    descKey: 'textLines.description',
    keywords: ['text', 'lines', 'dedupe', 'sort', 'trim', '去重', '排序', '文本'],
    icon: 'Aa',
    component: lazy(() => import('./tools/text-lines/Tool')),
  },
];

export function getTools(t: (key: TranslationKey) => string): ToolRegistration[] {
  return toolDefs.map((d) => ({
    id: d.id,
    name: t(d.nameKey),
    description: t(d.descKey),
    keywords: d.keywords,
    icon: d.icon,
    component: d.component,
  }));
}

export function findTool(id: string, t: (key: TranslationKey) => string): ToolRegistration | undefined {
  return getTools(t).find((tool) => tool.id === id);
}
