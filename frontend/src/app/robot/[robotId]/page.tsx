'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Layout, Typography, Space, Button, Card, Spin, Tag } from 'antd'
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts'
import { useWebSocket } from '../../../hooks/useWebSocket'
import { Robot } from '../../../types/robot'

const { Header, Content } = Layout
const { Title, Text } = Typography

function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function RobotDetailPage() {
  const pathname = usePathname()
  const robotId = pathname?.split('/').pop() || 'unknown'
  const [history, setHistory] = useState<Robot[]>([])
  const [liveRobot, setLiveRobot] = useState<Robot | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await fetch(`/api/telemetry/${encodeURIComponent(robotId)}?hours=6`)
        const data = await response.json()
        if (Array.isArray(data.data)) {
          setHistory(data.data.map((item: any) => ({ ...item, timestamp: item.timestamp })))
        }
      } catch (error) {
        console.error('Failed to load history', error)
      } finally {
        setLoading(false)
      }
    }
    fetchHistory()
  }, [robotId])

  const handleLiveMessage = (event: MessageEvent) => {
    try {
      const message = JSON.parse(event.data)
      if (message.type !== 'telemetry' || !message.data) return
      const telemetry = message.data as Robot
      if (telemetry.robotId !== robotId) return
      setLiveRobot(telemetry)
      setHistory((prev) => [telemetry, ...prev].slice(0, 200))
    } catch (error) {
      console.error(error)
    }
  }

  useWebSocket('ws://127.0.0.1:8080/dashboard', handleLiveMessage)

  const chartData = useMemo(
    () =>
      history
        .slice()
        .reverse()
        .map((item) => ({
          timestamp: formatTime(item.timestamp),
          batteryPercentage: item.batteryPercentage,
          wifiSignalStrength: item.wifiSignalStrength,
          temperature: item.temperature,
          memoryUsage: item.memoryUsage,
        })),
    [history]
  )

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ background: '#001529', padding: '0 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <Title level={2} style={{ color: 'white', margin: 0 }}>
            Robot Detail: {robotId}
          </Title>
        </div>
      </Header>
      <Content style={{ padding: '24px' }}>
        {loading ? (
          <Spin size="large" />
        ) : (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Card title="Robot Summary" variant="borderless">
              <Space direction="vertical" style={{ width: '100%' }}>
                <Text>Showing the last 6 hours of historical telemetry.</Text>
                <Text type="secondary">Real-time updates continue while you are on this page.</Text>
                <Button type="default" href="/">
                  Back to dashboard
                </Button>
              </Space>
            </Card>

            <Card title="Battery Percentage" variant="borderless">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="timestamp" />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="batteryPercentage" stroke="#1890ff" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card title="WiFi Signal Strength" variant="borderless">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="timestamp" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="wifiSignalStrength" stroke="#52c41a" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card title="Temperature" variant="borderless">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="timestamp" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="temperature" stroke="#faad14" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card title="Memory Usage" variant="borderless">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="timestamp" />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="memoryUsage" stroke="#722ed1" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </Space>
        )}
      </Content>
    </Layout>
  )
}
