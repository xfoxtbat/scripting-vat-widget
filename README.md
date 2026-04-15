# Scripting VAT Widget v6

紧凑表格版：
- 去掉每行单独的销项/进项块，改成双列表格
- 去掉票号
- 先填价税合计，再填税率
- 税率解析优化：1=1%，13=13%，也兼容 13% / 0.13
- 保留稳定结构：List + Section + runInApp:false
