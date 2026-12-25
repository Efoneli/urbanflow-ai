import json, unittest, math
from pathlib import Path
import numpy as np
import pandas as pd
ROOT=Path(__file__).resolve().parents[1]
class ResearchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m=json.loads((ROOT/'outputs/metrics.json').read_text())
        cls.p=pd.read_csv(ROOT/'outputs/test_predictions.csv',parse_dates=['timestamp'])
        cls.raw=pd.read_csv(ROOT/'data/Metro_Interstate_Traffic_Volume.csv.gz',parse_dates=['date_time'])
        cls.h=cls.raw.groupby('date_time').traffic_volume.first().sort_index().asfreq('h')
    def test_quality_counts(self):
        q=self.m['data_quality']
        self.assertEqual(len(self.raw),q['raw_rows'])
        self.assertEqual(self.h.notna().sum(),q['unique_hours'])
        self.assertEqual(self.h.isna().sum(),q['missing_hours'])
        self.assertEqual(q['raw_rows']-q['unique_hours'],q['duplicate_rows'])
        self.assertEqual(sum(v['count'] for v in self.m['splits'].values()),q['eligible_hours'])
    def test_chronology(self):
        s=self.m['splits'];self.assertLess(s['train']['end'],s['validation']['start'])
        self.assertLess(s['validation']['end'],s['test']['start'])
        self.assertEqual(len(self.p),s['test']['count'])
        self.assertTrue(self.p.timestamp.is_monotonic_increasing)
        self.assertFalse(self.p.timestamp.duplicated().any())
        self.assertTrue((self.p.timestamp>=pd.Timestamp(s['test']['start'])).all())
    def test_exact_baselines(self):
        for name,lag in [('Persistence',1),('Daily seasonal naive',24),('Weekly seasonal naive',168)]:
            actual=self.h.shift(lag).reindex(self.p.timestamp).to_numpy()
            np.testing.assert_array_equal(actual,self.p[name])
        np.testing.assert_array_equal(self.h.reindex(self.p.timestamp),self.p.actual)
    def test_metrics(self):
        for name,m in self.m['models'].items():
            err=self.p[name]-self.p.actual
            self.assertAlmostEqual(float(np.sqrt(np.mean(err**2))),m['test']['rmse'],places=3)
            self.assertAlmostEqual(float(np.mean(abs(err))),m['test']['mae'],places=3)
            self.assertGreaterEqual(self.p[name].min(),0)
        self.assertEqual(self.m['selected_model'],min(self.m['models'],key=lambda x:self.m['models'][x]['validation']['rmse']))
        self.assertEqual(self.m['baseline'],min(['Persistence','Daily seasonal naive','Weekly seasonal naive'],key=lambda x:self.m['models'][x]['validation']['rmse']))
    def test_scenario_baseline(self):
        daily=self.h.resample('D').agg(['count','sum'])
        complete=daily[daily['count']==24]
        self.assertEqual(len(complete),self.m['summary']['complete_days'])
        self.assertAlmostEqual(complete['sum'].mean(),self.m['summary']['mean_daily_vehicles'],places=2)
    def test_dashboard_data(self):
        js=(ROOT/'assets/report-data.js').read_text()
        d=json.loads(js.removeprefix('window.URBANFLOW_DATA = ').strip().removesuffix(';'))
        self.assertEqual(d['selected_model'],self.m['selected_model'])
        self.assertEqual(len(d['predictions']),len(self.p))
        self.assertEqual(len(d['heatmap']),7)
        self.assertTrue(all(len(row)==24 for row in d['heatmap']))
        self.assertEqual(len(d['profile']),24)
if __name__=='__main__': unittest.main()
