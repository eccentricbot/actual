import type { DataEntity, PayeeEntity } from '@actual-app/core/types/models';
import { renderHook } from '@testing-library/react';

import type { QueryDataEntity } from '#components/reports/ReportOptions';
import { SpreadsheetProvider, useSpreadsheet } from '#hooks/useSpreadsheet';

import { createCustomSpreadsheet } from './custom-spreadsheet';
import { fetchSpreadsheetQueryData } from './fetchSpreadsheetQueryData';

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn().mockResolvedValue({ filters: [] }),
  listen: vi.fn(() => vi.fn()),
}));
vi.mock('./fetchSpreadsheetQueryData');

const transaction: QueryDataEntity = {
  date: '2026-01',
  category: 'category',
  categoryHidden: false,
  categoryGroup: 'group',
  categoryGroupHidden: false,
  account: 'account',
  accountOffBudget: false,
  payee: 'payee',
  transferAccount: '',
  notes: '#red #circle',
  amount: -100,
};

it.each([
  { categoryHidden: true },
  { categoryGroupHidden: true },
  { accountOffBudget: true },
  { category: null },
])(
  'does not create empty combinations from excluded transactions %j',
  async excluded => {
    vi.mocked(fetchSpreadsheetQueryData).mockResolvedValue({
      assets: [],
      debts: [
        { ...transaction, ...excluded },
        { ...transaction, notes: '#red', amount: -50 },
        { ...transaction, notes: '#red', amount: -25, date: '2026-02' },
      ],
    });
    const { result } = renderHook(useSpreadsheet, {
      wrapper: SpreadsheetProvider,
    });
    const setData = vi.fn<(data: DataEntity) => void>();
    await createCustomSpreadsheet({
      startDate: '2026-01',
      endDate: '2026-02',
      interval: 'Monthly',
      categories: { list: [], grouped: [] },
      conditions: [],
      conditionsOp: 'and',
      showEmpty: true,
      showOffBudget: false,
      showHiddenCategories: false,
      showUncategorized: false,
      trimIntervals: false,
      groupBy: 'Tag',
      tags: [
        { id: 'red', tag: 'red' },
        { id: 'circle', tag: 'circle' },
      ],
    })(result.current, setData);

    const data = setData.mock.calls[0][0];
    expect(data.data?.map(group => group.name)).toEqual(
      expect.arrayContaining(['#red', '#circle', 'Untagged']),
    );
    expect(data.data).toHaveLength(3);
    expect(data.totalDebts).toBe(-75);
    expect(data.intervalData.map(interval => interval.totalDebts)).toEqual([
      -50, -25,
    ]);
  },
);

it('rolls monthly rows up into calendar quarters for Quarterly reports', async () => {
  vi.mocked(fetchSpreadsheetQueryData).mockResolvedValue({
    assets: [],
    debts: [
      { ...transaction, notes: '#red', amount: -50, date: '2026-01' },
      { ...transaction, notes: '#red', amount: -25, date: '2026-03' },
      { ...transaction, notes: '#red', amount: -10, date: '2026-04' },
      { ...transaction, notes: '#red', amount: -5, date: '2026-09' },
    ],
  });
  const { result } = renderHook(useSpreadsheet, {
    wrapper: SpreadsheetProvider,
  });
  const setData = vi.fn<(data: DataEntity) => void>();
  await createCustomSpreadsheet({
    startDate: '2026-01-01',
    endDate: '2026-09-30',
    interval: 'Quarterly',
    categories: { list: [], grouped: [] },
    conditions: [],
    conditionsOp: 'and',
    showEmpty: false,
    showOffBudget: false,
    showHiddenCategories: false,
    showUncategorized: false,
    trimIntervals: false,
    groupBy: 'Tag',
    tags: [{ id: 'red', tag: 'red' }],
  })(result.current, setData);

  const data = setData.mock.calls[0][0];
  expect(data.intervalData.map(interval => interval.date)).toEqual([
    "Q1 '26",
    "Q2 '26",
    "Q3 '26",
  ]);
  expect(data.intervalData.map(interval => interval.totalDebts)).toEqual([
    -75, -10, -5,
  ]);
  expect(data.intervalData.map(interval => interval.intervalEndDate)).toEqual([
    '2026-03-31',
    '2026-06-30',
    '2026-09-30',
  ]);
  expect(data.totalDebts).toBe(-90);
});

describe('net totals', () => {
  const payees = [
    { id: 'A', name: 'A' },
    { id: 'B', name: 'B' },
  ] as PayeeEntity[];

  async function runNetReport(
    balanceTypeOp: 'netAssets' | 'netDebts',
    assets: QueryDataEntity[],
    debts: QueryDataEntity[],
  ) {
    vi.mocked(fetchSpreadsheetQueryData).mockResolvedValue({ assets, debts });
    const { result } = renderHook(useSpreadsheet, {
      wrapper: SpreadsheetProvider,
    });
    const setData = vi.fn<(data: DataEntity) => void>();
    await createCustomSpreadsheet({
      startDate: '2026-01-01',
      endDate: '2026-02-28',
      interval: 'Monthly',
      categories: { list: [], grouped: [] },
      conditions: [],
      conditionsOp: 'and',
      showEmpty: false,
      showOffBudget: false,
      showHiddenCategories: false,
      showUncategorized: true,
      trimIntervals: false,
      groupBy: 'Payee',
      balanceTypeOp,
      payees,
    })(result.current, setData);
    return setData.mock.calls[0][0];
  }

  it.each([
    {
      balanceTypeOp: 'netDebts' as const,
      name: 'Net Payment does not let a deposit offset another row',
      assets: [{ ...transaction, payee: 'B', amount: 80 }],
      debts: [{ ...transaction, payee: 'A', amount: -100 }],
      rows: [['A', -100]],
      total: -100,
      perInterval: [-100, 0],
    },
    {
      balanceTypeOp: 'netDebts' as const,
      name: 'Net Payment keeps refunds from later intervals',
      assets: [{ ...transaction, payee: 'A', date: '2026-02', amount: 60 }],
      debts: [{ ...transaction, payee: 'A', amount: -100 }],
      rows: [['A', -40]],
      total: -40,
      perInterval: [-100, 0],
    },
    {
      balanceTypeOp: 'netAssets' as const,
      name: 'Net Deposit does not let a payment offset another row',
      assets: [{ ...transaction, payee: 'A', amount: 100 }],
      debts: [{ ...transaction, payee: 'B', amount: -80 }],
      rows: [['A', 100]],
      total: 100,
      perInterval: [100, 0],
    },
    {
      balanceTypeOp: 'netAssets' as const,
      name: 'Net Deposit keeps reversals from later intervals',
      assets: [{ ...transaction, payee: 'A', amount: 100 }],
      debts: [{ ...transaction, payee: 'A', date: '2026-02', amount: -60 }],
      rows: [['A', 40]],
      total: 40,
      perInterval: [100, 0],
    },
  ])(
    '$name',
    async ({ balanceTypeOp, assets, debts, rows, total, perInterval }) => {
      const data = await runNetReport(balanceTypeOp, assets, debts);
      const groups = data.data ?? [];

      expect(groups.map(row => [row.name, row[balanceTypeOp]])).toEqual(rows);
      expect(data[balanceTypeOp]).toBe(total);
      expect(data[balanceTypeOp]).toBe(
        groups.reduce((sum, row) => sum + row[balanceTypeOp], 0),
      );
      expect(
        data.intervalData.map(interval => interval[balanceTypeOp]),
      ).toEqual(perInterval);
    },
  );
});
