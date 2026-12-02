import config from '../../../../playwright.config';

export default {
  ...config,
  testDir: '../../../../tests/web-pc',
  projects: config.projects?.map(project => ({
    ...project,
    dependencies: [],
    use: { ...project.use, storageState: undefined },
  })),
};
