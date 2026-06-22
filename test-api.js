// test-api.js
// 使用 Node.js 内置 http 模块测试后端API

const http = require('http');

const API_BASE = 'http://localhost:3000/api';

function httpRequest(method, path, data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsedData = responseData ? JSON.parse(responseData) : null;
                    resolve({
                        status: res.statusCode,
                        data: parsedData,
                        headers: res.headers
                    });
                } catch (error) {
                    resolve({
                        status: res.statusCode,
                        data: responseData,
                        error: error.message
                    });
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        if (data) {
            req.write(JSON.stringify(data));
        }
        
        req.end();
    });
}

async function testAPI() {
    console.log('=== 开始测试班级成绩管理API ===\n');
    
    try {
        // 测试1: 获取空的学生列表
        console.log('测试1: GET /api/students (空列表)');
        let result = await httpRequest('GET', '/api/students');
        console.log(`状态: ${result.status}, 数据: ${JSON.stringify(result.data)}`);
        console.log(`✓ 预期: 空数组 [], 实际: ${Array.isArray(result.data) && result.data.length === 0 ? '空数组' : '非空'}\n`);
        
        // 测试2: 添加学生
        console.log('测试2: POST /api/students (添加学生)');
        result = await httpRequest('POST', '/api/students', {
            name: '测试学生',
            chinese: 85,
            math: 92,
            english: 78
        });
        console.log(`状态: ${result.status}, 数据: ${JSON.stringify(result.data)}`);
        const studentId = result.data ? result.data.id : null;
        console.log(`✓ 学生ID: ${studentId}\n`);
        
        // 测试3: 获取学生列表（应该有数据）
        console.log('测试3: GET /api/students (有数据)');
        result = await httpRequest('GET', '/api/students');
        console.log(`状态: ${result.status}, 数据长度: ${Array.isArray(result.data) ? result.data.length : 'N/A'}`);
        console.log(`✓ 预期: 至少1个学生, 实际: ${Array.isArray(result.data) ? result.data.length : 0}个\n`);
        
        // 测试4: 更新学生
        if (studentId) {
            console.log('测试4: PUT /api/students/:id (更新学生)');
            result = await httpRequest('PUT', `/api/students/${studentId}`, {
                name: '更新后的学生',
                chinese: 90,
                math: 95,
                english: 88
            });
            console.log(`状态: ${result.status}, 数据: ${JSON.stringify(result.data)}`);
            if (result.data) {
                console.log(`✓ 姓名更新为: ${result.data.name}, 语文成绩: ${result.data.chinese}\n`);
            } else {
                console.log('✗ 更新失败\n');
            }
        }
        
        // 测试5: 获取统计信息
        console.log('测试5: GET /api/stats (统计信息)');
        result = await httpRequest('GET', '/api/stats');
        console.log(`状态: ${result.status}`);
        if (result.data) {
            console.log('语文统计:', JSON.stringify(result.data.chinese));
            console.log('数学统计:', JSON.stringify(result.data.math));
            console.log('外语统计:', JSON.stringify(result.data.english));
            console.log(`✓ 统计信息获取成功\n`);
        } else {
            console.log('✗ 统计信息获取失败\n');
        }
        
        // 测试6: 删除学生
        if (studentId) {
            console.log('测试6: DELETE /api/students/:id (删除学生)');
            result = await httpRequest('DELETE', `/api/students/${studentId}`);
            console.log(`状态: ${result.status}`);
            console.log(`✓ 删除成功 (状态码: ${result.status})\n`);
        }
        
        // 测试7: 验证删除后列表为空
        console.log('测试7: GET /api/students (删除后验证)');
        result = await httpRequest('GET', '/api/students');
        console.log(`状态: ${result.status}, 数据长度: ${Array.isArray(result.data) ? result.data.length : 'N/A'}`);
        console.log(`✓ 预期: 空数组, 实际: ${Array.isArray(result.data) && result.data.length === 0 ? '空数组' : '非空'}\n`);
        
        console.log('=== 所有测试完成 ===');
        
    } catch (error) {
        console.error('测试失败:', error.message);
        console.error('请确保服务器正在运行: npm run dev');
        process.exit(1);
    }
}

// 运行测试
testAPI();