// 文件名需兼容不区分大小写的磁盘，原入口的公开地址保持不变。
/** @param {{ path: string }} file */
export const documentSlugs = ({ path }) =>
  path === 'career/interview-prep/entry.mdx' ? ['career', 'interview-prep', 'INDEX'] : undefined;
