// test-data-persistence.js
// 测试数据持久化功能

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data', 'students.json');

function testDataPersistence() {
    console.log('=== 测试数据持久化 ===\n');
    
    try {
        // 检查文件是否存在
        if (fs.existsSync(DATA_FILE)) {
            console.log(`1. 数据文件存在: ${DATA_FILE}`);
            
            // 读取文件内容
            const content = fs.readFileSync(DATA_FILE, 'utf-8');
            console.log(`2. 文件内容长度: ${content.length} 字符`);
            
            // 尝试解析JSON
            try {
                const data = JSON.parse(content);
                console.log(`3. JSON解析成功，数据类型: ${Array.isArray(data) ? '数组' : typeof data}`);
                console.log(`   数据长度: ${Array.isArray(data) ? data.length : 'N/A'}`);
                
                if (Array.isArray(data) && data.length > 0) {
                    console.log('   示例数据:');
                    data.slice(0, 2).forEach((item, i) => {
                        console.log(`   [${i}] ID: ${item.id}, 姓名: ${item.name}, 成绩: 语文${item.chinese}/数学${item.math}/外语${item.english}`);
                    });
                }
            } catch (parseError) {
                console.log(`3. JSON解析失败: ${parseError.message}`);
            }
            
            // 检查文件权限
            try {
                fs.accessSync(DATA_FILE, fs.constants.R_OK | fs.constants.W_OK);
                console.log('4. 文件读写权限: ✓ 正常');
            } catch (permError) {
                console.log(`4. 文件读写权限: ✗ 异常 - ${permError.message}`);
            }
            
        } else {
            console.log(`1. 数据文件不存在: ${DATA_FILE}`);
            console.log('   服务器启动时会自动创建此文件');
        }
        
        // 检查目录权限
        const dataDir = path.dirname(DATA_FILE);
        if (!fs.existsSync(dataDir)) {
            console.log(`5. 数据目录不存在: ${dataDir}`);
            console.log('   尝试创建目录...');
            try {
                fs.mkdirSync(dataDir, { recursive: true });
                console.log('   目录创建成功');
            } catch (mkdirError) {
                console.log(`   目录创建失败: ${mkdirError.message}`);
            }
        } else {
            console.log(`5. 数据目录存在: ${dataDir}`);
            
            try {
                fs.accessSync(dataDir, fs.constants.R_OK | fs.constants.W_OK);
                console.log('   目录读写权限: ✓ 正常');
            } catch (dirPermError) {
                console.log(`   目录读写权限: ✗ 异常 - ${dirPermError.message}`);
            }
        }
        
        console.log('\n=== 数据持久化测试完成 ===');
        console.log('提示: 服务器启动时会自动创建 data/students.json 文件');
        console.log('      每次数据变更（增删改）都会自动保存到该文件');
        
    } catch (error) {
        console.error('测试过程中发生错误:', error.message);
    }
}

// 运行测试
testDataPersistence();