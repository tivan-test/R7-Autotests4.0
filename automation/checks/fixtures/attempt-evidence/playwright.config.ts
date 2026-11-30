import config from '../../../../playwright.config';

export default {
  ...config,
  testDir: '.',
  projects: config.projects?.map(project => ({
    ...project,
    testMatch: 'process.pw.ts',
    dependencies: [],
    use: { ...project.use, storageState: undefined },
  })),
};
