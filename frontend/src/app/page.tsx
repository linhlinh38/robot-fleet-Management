'use client'

import { useMemo, useState, useCallback, useEffect } from 'react'
import Link from 'next/link'
import { Layout, Typography, Table, Tag, Badge, Space, notification, Button, Card } from 'antd'
import { DesktopOutlined, ApiOutlined, FireOutlined, DatabaseOutlined } from '@ant-design/icons'
import { useWebSocket } from '../hooks/useWebSocket'
import { Robot, Alert } from '../types/robot'

const { Header, Content } = Layout
const { Title, Text } = Typography

function buildRobotKey(robotId: string) {
  return `robot-${robotId}`
}

export default function Dashboard() {
  const [robotsById, setRobotsById] = useState<Record<string, Robot>>({})
  const [alerts, setAlerts] = useState<Alert[]>([])

  const addAlert = useCallback((alert: Alert) => {
    setAlerts((current) => {
      const existingIndex = current.findIndex((item) => item.id === alert.id)
      if (existingIndex >= 0) {
        const copy = [...current]
        copy[existingIndex] = alert
        return copy
      }
      return [...current, alert]
    })
  }, [])

  const clearAlertsForRobot = useCallback((robotId: string) => {
    setAlerts((current) => current.filter((alert) => alert.robotId !== robotId))
  }, [])

  const processTelemetry = useCallback(
    (telemetry: Robot) => {
      setRobotsById((prev) => {
        const updated: Robot = {
          ...telemetry,
          lastSeen: new Date().toISOString(),
        }

        if (telemetry.batteryPercentage < 20 && !telemetry.isCharging) {
          const lowAlert: Alert = {
            id: `${telemetry.robotId}-low`,
            robotId: telemetry.robotId,
            type: 'low_battery',
            message: `Robot ${telemetry.robotId} is low battery!`,
            timestamp: new Date().toISOString(),
            acknowledged: false,
          }
          addAlert(lowAlert)

          const timestamp = new Date(telemetry.timestamp).getTime()
          if (Date.now() - timestamp >= 5 * 60 * 1000) {
            const criticalAlert: Alert = {
              id: `${telemetry.robotId}-critical`,
              robotId: telemetry.robotId,
              type: 'critical_battery',
              message: `Robot ${telemetry.robotId} will be shut down soon!`,
              timestamp: new Date().toISOString(),
              acknowledged: false,
            }
            addAlert(criticalAlert)
          }
        } else {
          clearAlertsForRobot(telemetry.robotId)
        }

        return {
          ...prev,
          [telemetry.robotId]: updated,
        }
      })
    },
    [addAlert, clearAlertsForRobot]
  )

  const handleRobotUpdate = useCallback(
    (event: MessageEvent) => {
      try {
        const message = JSON.parse(event.data)
        if (message.type !== 'telemetry' || !message.data) return

        const telemetry = message.data as Robot
        processTelemetry(telemetry)
      } catch (error) {
        console.error('Failed to parse telemetry message', error)
      }
    },
    [processTelemetry]
  )

  const triggerTestAlert = useCallback(
    (robotId: string, batteryPercentage: number, isCharging: boolean, ageMinutes = 0) => {
      processTelemetry({
        robotId,
        batteryPercentage,
        wifiSignalStrength: -72,
        isCharging,
        temperature: 45,
        memoryUsage: 40,
        timestamp: new Date(Date.now() - ageMinutes * 60 * 1000).toISOString(),
      })
    },
    [processTelemetry]
  )

  const { isConnected } = useWebSocket('ws://127.0.0.1:8080/dashboard', handleRobotUpdate)

  useEffect(() => {
    alerts.forEach((alert) => {
      if (alert.type === 'low_battery') {
        notification.warning({
          message: 'Low Battery Alert',
          description: alert.message,
          duration: 6,
        })
      }
      if (alert.type === 'critical_battery') {
        notification.error({
          message: 'Critical Battery Alert',
          description: alert.message,
          duration: 8,
        })
      }
    })
  }, [alerts])

  const robotRows = useMemo(
    () =>
      Object.values(robotsById).map((robot) => ({
        key: buildRobotKey(robot.robotId),
        robotId: robot.robotId,
        status: robot.batteryPercentage < 20 && !robot.isCharging ? 'warning' : 'online',
        battery: `${robot.batteryPercentage.toFixed(0)}%`,
        wifi: `${robot.wifiSignalStrength} dBm`,
        charging: robot.isCharging ? 'Charging' : 'Discharging',
        temperature: `${robot.temperature.toFixed(1)}°C`,
        memory: `${robot.memoryUsage.toFixed(0)}%`,
        lastSeen: robot.lastSeen ? new Date(robot.lastSeen).toLocaleTimeString() : '-',
      })),
    [robotsById]
  )

  const columns = [
    {
      title: 'Robot ID',
      dataIndex: 'robotId',
      key: 'robotId',
      render: (value: string) => (
        <Link href={`/robot/${encodeURIComponent(value)}`}>
          <Text strong style={{ color: '#1890ff' }}>
            {value}
          </Text>
        </Link>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'warning' ? 'orange' : 'green'}>
          {status === 'warning' ? 'Warning' : 'Online'}
        </Tag>
      ),
    },
    {
      title: 'Battery',
      dataIndex: 'battery',
      key: 'battery',
      render: (value: string) => (
        <Space>
          <DesktopOutlined />
          {value}
        </Space>
      ),
    },
    {
      title: 'WiFi',
      dataIndex: 'wifi',
      key: 'wifi',
      render: (value: string) => (
        <Space>
          <ApiOutlined />
          {value}
        </Space>
      ),
    },
    {
      title: 'Charging',
      dataIndex: 'charging',
      key: 'charging',
      render: (value: string) => (
        <Tag color={value === 'Charging' ? 'blue' : 'default'}>{value}</Tag>
      ),
    },
    {
      title: 'Temperature',
      dataIndex: 'temperature',
      key: 'temperature',
      render: (value: string) => (
        <Space>
          <FireOutlined />
          {value}
        </Space>
      ),
    },
    {
      title: 'Memory',
      dataIndex: 'memory',
      key: 'memory',
      render: (value: string) => (
        <Space>
          <DatabaseOutlined />
          {value}
        </Space>
      ),
    },
    {
      title: 'Last Seen',
      dataIndex: 'lastSeen',
      key: 'lastSeen',
    },
  ]

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ background: '#001529', padding: '0 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <Title level={2} style={{ color: 'white', margin: 0 }}>
            🤖 Robot Fleet Dashboard
          </Title>
          <div style={{ marginLeft: 'auto' }}>
            <Badge status={isConnected ? 'success' : 'default'} text={isConnected ? 'Connected' : 'Disconnected'} />
          </div>
        </div>
      </Header>

      <Content style={{ padding: '24px' }}>
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <Card>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Text type="secondary">Live data updates in real time from the robot WebSocket feed.</Text>
              <Space wrap>
                <Button type="primary" onClick={() => window.location.reload()}>
                  Reload Page
                </Button>
                <Button
                  type="default"
                  onClick={() => triggerTestAlert('TEST_ROBOT', 12, false, 0)}
                >
                  Force Low Battery Alert
                </Button>
                <Button
                  type="primary"
                  danger
                  onClick={() => triggerTestAlert('TEST_ROBOT', 12, false, 6)}
                >
                  Force Critical Battery Alert
                </Button>
                <Button
                  type="default"
                  onClick={() => triggerTestAlert('TEST_ROBOT', 80, false, 0)}
                >
                  Clear Alerts
                </Button>
              </Space>
            </Space>
          </Card>

          <Card title="Fleet Overview" variant="borderless">
            <Table columns={columns} dataSource={robotRows} pagination={false} rowKey="key" />
          </Card>

          <Card title="Active Alerts" variant="borderless">
            {alerts.length === 0 ? (
              <Text>No active alerts.</Text>
            ) : (
              alerts.map((alert) => (
                <Card type="inner" key={alert.id} style={{ marginBottom: 12 }}>
                  <Space direction="vertical">
                    <Text strong>{alert.message}</Text>
                    <Text type="secondary">{new Date(alert.timestamp).toLocaleString()}</Text>
                  </Space>
                </Card>
              ))
            )}
          </Card>
        </Space>
      </Content>
    </Layout>
  )
}
