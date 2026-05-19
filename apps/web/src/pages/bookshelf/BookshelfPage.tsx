import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  App,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Spin,
  Typography
} from 'antd';
import type { CreateBookInput } from '@mynovel/shared/types';
import { createBook, listBooks } from '../../api/books';

const { Title, Paragraph, Text } = Typography;

export const BookshelfPage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<CreateBookInput>();

  const booksQuery = useQuery({ queryKey: ['books'], queryFn: listBooks });

  const createMutation = useMutation({
    mutationFn: createBook,
    onSuccess: (book) => {
      void queryClient.invalidateQueries({ queryKey: ['books'] });
      setOpen(false);
      form.resetFields();
      message.success('书籍已创建，正在进入工作台');
      navigate(`/books/${book.id}/workbench`);
    }
  });

  const content = useMemo(() => {
    if (booksQuery.isLoading) {
      return <Spin size='large' />;
    }

    if (!booksQuery.data?.length) {
      return <Empty description='还没有书籍，先创建第一本小说项目。' />;
    }

    return (
      <Row gutter={[16, 16]}>
        {booksQuery.data.map((book) => (
          <Col key={book.id} xs={24} md={12} xl={8}>
            <Card
              hoverable
              style={{ height: '100%' }}
              onClick={() => navigate(`/books/${book.id}/dashboard`)}
            >
              <Space direction='vertical' size={8} style={{ width: '100%' }}>
                <Title level={4} style={{ margin: 0 }}>
                  {book.title}
                </Title>
                <Text type='secondary'>{book.genre}</Text>
                <Paragraph ellipsis={{ rows: 3 }} style={{ minHeight: 66 }}>
                  {book.description}
                </Paragraph>
                <Text>章节: {book.totalChapters} / {book.plannedChapters}</Text>
                <Text>总字数: {book.totalWords}</Text>
                <Text type='secondary'>最近更新: {new Date(book.updatedAt).toLocaleString()}</Text>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>
    );
  }, [booksQuery.data, booksQuery.isLoading, navigate]);

  return (
    <>
      <div style={{ minHeight: '100vh', background: '#111827', color: '#fff', padding: 24 }}>
        <Space direction='vertical' size={24} style={{ width: '100%' }}>
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <div>
              <Title level={2} style={{ color: '#fff', margin: 0 }}>
                小说书架
              </Title>
              <Text type='secondary'>本地运行、长期创作、围绕一本小说管理完整资料与 AI 工作流。</Text>
            </div>
            <Button type='primary' size='large' onClick={() => setOpen(true)}>
              新建书籍
            </Button>
          </Space>
          {content}
        </Space>
      </div>

      <Modal
        title='新建书籍'
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={createMutation.isPending}
        destroyOnHidden
      >
        <Form form={form} layout='vertical' onFinish={(values) => createMutation.mutate(values)}>
          <Form.Item name='title' label='书名' rules={[{ required: true, message: '请输入书名' }]}>
            <Input placeholder='例如：万界归途' />
          </Form.Item>
          <Form.Item name='genre' label='类型' rules={[{ required: true, message: '请输入类型' }]}>
            <Input placeholder='例如：玄幻、都市、悬疑' />
          </Form.Item>
          <Form.Item name='plannedChapters' label='预计章节数' rules={[{ required: true, message: '请输入预计章节数' }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name='targetWordsPerChapter' label='每章预计字数' rules={[{ required: true, message: '请输入每章预计字数' }]}>
            <InputNumber min={100} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name='description' label='小说简介' rules={[{ required: true, message: '请输入简介' }]}>
            <Input.TextArea rows={5} placeholder='概述故事核心设定、主题与主线。' />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};
