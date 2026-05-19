import { useQuery } from '@tanstack/react-query';
import { Button, Card, Col, Empty, List, Progress, Row, Space, Spin, Statistic, Typography } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import { getDashboard } from '../../api/books';

const { Title, Text, Paragraph } = Typography;

export const BookDashboardPage = () => {
  const { bookId = '' } = useParams();
  const navigate = useNavigate();
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', bookId],
    queryFn: () => getDashboard(bookId),
    enabled: Boolean(bookId)
  });

  if (dashboardQuery.isLoading) {
    return <Spin size='large' style={{ margin: 40 }} />;
  }

  if (!dashboardQuery.data) {
    return <Empty description='未找到书籍项目' />;
  }

  const { meta, plotThreadCounts, unresolvedPlotThreads, mainCharacterSummaries, recentChapters, recentRuns, recentFailedRuns, pendingAuditChapters } = dashboardQuery.data;
  const progress = meta.plannedChapters ? Math.min(100, Math.round((meta.totalChapters / meta.plannedChapters) * 100)) : 0;

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', padding: 24 }}>
      <Space direction='vertical' size={20} style={{ width: '100%' }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <div>
            <Title level={2} style={{ color: '#fff', margin: 0 }}>{meta.title}</Title>
            <Text type='secondary'>{meta.genre}</Text>
            <Paragraph style={{ color: '#cbd5e1', marginTop: 8 }}>{meta.description}</Paragraph>
          </div>
          <Space>
            <Button onClick={() => navigate('/')}>返回书架</Button>
            <Button onClick={() => navigate(`/books/${bookId}/workbench`)} type='primary'>进入写作工作台</Button>
          </Space>
        </Space>

        <Row gutter={[16, 16]}>
          <Col span={6}><Card><Statistic title='总章节数' value={meta.totalChapters} /></Card></Col>
          <Col span={6}><Card><Statistic title='总字数' value={meta.totalWords} /></Card></Col>
          <Col span={6}><Card><Statistic title='未解决伏笔' value={unresolvedPlotThreads} /></Card></Col>
          <Col span={6}><Card><Statistic title='最近编辑' value={new Date(meta.updatedAt).toLocaleString()} /></Card></Col>
        </Row>

        <Card title='写作进度'>
          <Progress percent={progress} status='active' />
          <Text>{meta.totalChapters} / {meta.plannedChapters} 章，目标每章 {meta.targetWordsPerChapter} 字</Text>
        </Card>

        <Row gutter={[16, 16]}>
          <Col span={12}>
            <Card title='伏笔状态分布'>
              <Space direction='vertical'>
                <Text>planned: {plotThreadCounts.planned}</Text>
                <Text>seeded: {plotThreadCounts.seeded}</Text>
                <Text>progressing: {plotThreadCounts.progressing}</Text>
                <Text>resolved: {plotThreadCounts.resolved}</Text>
              </Space>
            </Card>
          </Col>
          <Col span={12}>
            <Card title='主要角色当前状态摘要'>
              {mainCharacterSummaries.length ? (
                <List
                  dataSource={mainCharacterSummaries}
                  renderItem={(item) => (
                    <List.Item>
                      <List.Item.Meta title={item.name} description={item.currentState || '暂无状态'} />
                    </List.Item>
                  )}
                />
              ) : (
                <Empty description='还没有主要角色' />
              )}
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]}>
          <Col span={8}>
            <Card title='最近章节摘要'>
              <List dataSource={recentChapters} renderItem={(item) => <List.Item>{`第 ${item.number} 章 · ${item.title || '未命名章节'}`}</List.Item>} />
            </Card>
          </Col>
          <Col span={8}>
            <Card title='最近工作流记录'>
              <List dataSource={recentRuns} renderItem={(item) => <List.Item>{`${item.type} · ${item.status}`}</List.Item>} />
            </Card>
          </Col>
          <Col span={8}>
            <Card title='待审计章节 / 最近失败工作流'>
              <List
                header='待审计章节'
                dataSource={pendingAuditChapters}
                renderItem={(item) => <List.Item>{`第 ${item.number} 章 · ${item.title || '未命名章节'}`}</List.Item>}
              />
              <List
                header='最近失败工作流'
                dataSource={recentFailedRuns}
                renderItem={(item) => <List.Item>{`${item.type} · ${item.error?.message || '执行失败'}`}</List.Item>}
              />
            </Card>
          </Col>
        </Row>
      </Space>
    </div>
  );
};
